import uuid
from typing import Any

from boto3.dynamodb.conditions import Key

from app.aws_clients import ddb_resource, from_ddb, to_ddb
from app.config import DDB_PREFIX, format_pkt, now_utc_iso
from app.plates import normalize_plate


class KantaDB:
    def __init__(self, prefix: str = DDB_PREFIX) -> None:
        self.prefix = prefix
        self.settings_tbl = ddb_resource.Table(f"{prefix}-settings")
        self.parties_tbl = ddb_resource.Table(f"{prefix}-parties")
        self.vehicles_tbl = ddb_resource.Table(f"{prefix}-vehicles")
        self.events_tbl = ddb_resource.Table(f"{prefix}-weigh-events")
        self.audit_tbl = ddb_resource.Table(f"{prefix}-audit-log")

    # ---- Settings & Kantas ----
    def list_kantas(self) -> list[dict[str, Any]]:
        resp = self.settings_tbl.scan()
        items = [from_ddb(x) for x in resp.get("Items", [])]
        items.sort(key=lambda k: k.get("kanta_id", ""))
        return items

    def get_settings(self, kanta_id: str) -> dict[str, Any] | None:
        resp = self.settings_tbl.get_item(Key={"kanta_id": kanta_id})
        item = resp.get("Item")
        return from_ddb(item) if item else None

    def put_settings(self, item: dict[str, Any]) -> None:
        self.settings_tbl.put_item(Item=to_ddb(item))

    def update_settings(self, kanta_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
        clean = {k: v for k, v in patch.items() if v is not None}
        if not clean:
            return self.get_settings(kanta_id)
        expr_parts = []
        names: dict[str, str] = {}
        values: dict[str, Any] = {}
        for idx, (k, v) in enumerate(clean.items()):
            nk = f"#k{idx}"
            vk = f":v{idx}"
            names[nk] = k
            values[vk] = to_ddb(v)
            expr_parts.append(f"{nk} = {vk}")
        resp = self.settings_tbl.update_item(
            Key={"kanta_id": kanta_id},
            UpdateExpression="SET " + ", ".join(expr_parts),
            ExpressionAttributeNames=names,
            ExpressionAttributeValues=values,
            ReturnValues="ALL_NEW",
        )
        return from_ddb(resp.get("Attributes", {}))

    def next_ticket_id(self, kanta_id: str) -> str:
        resp = self.settings_tbl.update_item(
            Key={"kanta_id": kanta_id},
            UpdateExpression="ADD ticket_seq :inc",
            ExpressionAttributeValues={":inc": 1},
            ReturnValues="UPDATED_NEW",
        )
        seq = int(from_ddb(resp["Attributes"]["ticket_seq"]))
        prefix = kanta_id.replace("-", "").upper()
        return f"{prefix}-{seq}"

    def update_beacon(self, kanta_id: str, beacon_payload: dict[str, Any]) -> None:
        self.settings_tbl.update_item(
            Key={"kanta_id": kanta_id},
            UpdateExpression="SET last_beacon = :b",
            ExpressionAttributeValues={":b": to_ddb(beacon_payload)},
        )

    # ---- Audit Log ----
    def write_audit(
        self,
        kanta_id: str,
        action: str,
        summary: str,
        actor: str = "system",
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        entry = {
            "kanta_id": kanta_id,
            "log_id": f"{now_utc_iso()}#{uuid.uuid4().hex[:6]}",
            "timestamp_pkt": format_pkt(),
            "action": action,
            "actor": actor,
            "summary": summary,
            "metadata": metadata or {},
        }
        self.audit_tbl.put_item(Item=to_ddb(entry))
        return entry

    def list_audit(self, kanta_id: str, limit: int = 100) -> list[dict[str, Any]]:
        resp = self.audit_tbl.query(
            KeyConditionExpression=Key("kanta_id").eq(kanta_id),
            ScanIndexForward=False,
            Limit=limit,
        )
        return [from_ddb(x) for x in resp.get("Items", [])]

    # ---- Parties & Vehicles ----
    def list_parties(self, kanta_id: str) -> list[dict[str, Any]]:
        resp = self.parties_tbl.query(KeyConditionExpression=Key("kanta_id").eq(kanta_id))
        items = [from_ddb(x) for x in resp.get("Items", [])]
        items.sort(key=lambda p: p.get("name", ""))
        return items

    def get_party(self, kanta_id: str, party_id: str) -> dict[str, Any] | None:
        resp = self.parties_tbl.get_item(Key={"kanta_id": kanta_id, "party_id": party_id})
        item = resp.get("Item")
        return from_ddb(item) if item else None

    def put_party(self, party: dict[str, Any]) -> None:
        self.parties_tbl.put_item(Item=to_ddb(party))

    def delete_party(self, kanta_id: str, party_id: str) -> None:
        for v in self.list_vehicles(kanta_id):
            if v.get("party_id") == party_id:
                self.delete_vehicle(kanta_id, v["plate_key"])
        self.parties_tbl.delete_item(Key={"kanta_id": kanta_id, "party_id": party_id})

    def adjust_party_balance(self, kanta_id: str, party_id: str, delta_pkr: int) -> dict[str, Any] | None:
        resp = self.parties_tbl.update_item(
            Key={"kanta_id": kanta_id, "party_id": party_id},
            UpdateExpression="ADD balance_pkr :d",
            ExpressionAttributeValues={":d": int(delta_pkr)},
            ReturnValues="ALL_NEW",
        )
        return from_ddb(resp.get("Attributes", {}))

    def record_payment(self, kanta_id: str, party_id: str, amount_pkr: int, note: str) -> dict[str, Any] | None:
        party = self.get_party(kanta_id, party_id)
        if not party:
            return None
        new_bal = max(0, int(round(float(party.get("balance_pkr", 0)))) - int(amount_pkr))
        payments = list(party.get("payments", []))
        payment_rec = {
            "payment_id": f"PAY-{uuid.uuid4().hex[:6].upper()}",
            "amount_pkr": int(amount_pkr),
            "note": note,
            "timestamp_pkt": format_pkt(),
            "created_at": now_utc_iso(),
        }
        payments.append(payment_rec)
        resp = self.parties_tbl.update_item(
            Key={"kanta_id": kanta_id, "party_id": party_id},
            UpdateExpression="SET balance_pkr = :b, payments = :p",
            ExpressionAttributeValues={":b": new_bal, ":p": to_ddb(payments)},
            ReturnValues="ALL_NEW",
        )
        return from_ddb(resp.get("Attributes", {}))

    def list_vehicles(self, kanta_id: str) -> list[dict[str, Any]]:
        resp = self.vehicles_tbl.query(KeyConditionExpression=Key("kanta_id").eq(kanta_id))
        items = [from_ddb(x) for x in resp.get("Items", [])]
        items.sort(key=lambda v: v.get("display_plate", ""))
        return items

    def get_vehicle(self, kanta_id: str, plate_key: str) -> dict[str, Any] | None:
        if not plate_key:
            return None
        resp = self.vehicles_tbl.get_item(Key={"kanta_id": kanta_id, "plate_key": plate_key})
        item = resp.get("Item")
        return from_ddb(item) if item else None

    def put_vehicle(self, vehicle: dict[str, Any]) -> None:
        self.vehicles_tbl.put_item(Item=to_ddb(vehicle))

    def delete_vehicle(self, kanta_id: str, plate_key: str) -> None:
        self.vehicles_tbl.delete_item(Key={"kanta_id": kanta_id, "plate_key": plate_key})

    def create_party_with_vehicles(
        self,
        kanta_id: str,
        name: str,
        phone: str,
        credit_limit_pkr: int,
        notes: str,
        vehicles_in: list[dict[str, Any]],
    ) -> tuple[dict[str, Any], list[dict[str, Any]]]:
        existing_keys = {v["plate_key"] for v in self.list_vehicles(kanta_id)}
        prepared_vehicles: list[dict[str, Any]] = []
        seen_new: set[str] = set()
        party_id = f"PTY-{uuid.uuid4().hex[:6].upper()}"

        for v in vehicles_in:
            pkey, display = normalize_plate(v["plate"])
            if not pkey:
                raise ValueError(f"Invalid plate number: {v['plate']}")
            if pkey in existing_keys or pkey in seen_new:
                raise FileExistsError(f"Plate {display} is already registered at {kanta_id}.")
            seen_new.add(pkey)
            prepared_vehicles.append(
                {
                    "kanta_id": kanta_id,
                    "plate_key": pkey,
                    "display_plate": display,
                    "party_id": party_id,
                    "vehicle_type": v["vehicle_type"],
                    "baseline_tare_kg": float(v.get("baseline_tare_kg") or 0.0),
                    "trusted": bool(v.get("trusted", True)),
                    "created_at": now_utc_iso(),
                }
            )

        party = {
            "kanta_id": kanta_id,
            "party_id": party_id,
            "name": name.strip(),
            "phone": phone.strip(),
            "credit_limit_pkr": int(credit_limit_pkr),
            "balance_pkr": 0,
            "notes": notes.strip(),
            "payments": [],
            "created_at": now_utc_iso(),
        }
        self.put_party(party)
        for v in prepared_vehicles:
            self.put_vehicle(v)
        return party, prepared_vehicles

    # ---- Weigh Events ----
    def list_weigh_events(self, kanta_id: str) -> list[dict[str, Any]]:
        resp = self.events_tbl.query(KeyConditionExpression=Key("kanta_id").eq(kanta_id))
        items = [from_ddb(x) for x in resp.get("Items", [])]
        items.sort(key=lambda e: e.get("created_at", ""), reverse=True)
        return items

    def get_weigh_event(self, kanta_id: str, ticket_id: str) -> dict[str, Any] | None:
        resp = self.events_tbl.get_item(Key={"kanta_id": kanta_id, "ticket_id": ticket_id})
        item = resp.get("Item")
        return from_ddb(item) if item else None

    def get_weigh_event_global(self, ticket_id: str) -> dict[str, Any] | None:
        resp = self.events_tbl.query(
            IndexName="ticket_id-index",
            KeyConditionExpression=Key("ticket_id").eq(ticket_id),
            Limit=1,
        )
        items = resp.get("Items", [])
        return from_ddb(items[0]) if items else None

    def put_weigh_event(self, event: dict[str, Any]) -> None:
        self.events_tbl.put_item(Item=to_ddb(event))

    def find_open_first_weigh(self, kanta_id: str, plate_key: str) -> dict[str, Any] | None:
        if not plate_key:
            return None
        for ev in self.list_weigh_events(kanta_id):
            if ev.get("plate_key") == plate_key and ev.get("is_open") is True:
                return ev
        return None

    def find_by_client_event_id(self, kanta_id: str, client_event_id: str) -> dict[str, Any] | None:
        if not client_event_id:
            return None
        for ev in self.list_weigh_events(kanta_id):
            if ev.get("client_event_id") == client_event_id:
                return ev
        return None

    def close_open_ticket(self, kanta_id: str, open_ticket_id: str, paired_with_ticket_id: str) -> None:
        self.events_tbl.update_item(
            Key={"kanta_id": kanta_id, "ticket_id": open_ticket_id},
            UpdateExpression="SET is_open = :f, #st = :st, paired_with_ticket_id = :p",
            ExpressionAttributeNames={"#st": "status"},
            ExpressionAttributeValues={
                ":f": False,
                ":st": "PAIRED_CLOSED",
                ":p": paired_with_ticket_id,
            },
        )
