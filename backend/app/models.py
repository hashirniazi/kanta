from typing import Any, Literal
from pydantic import BaseModel, Field


class InlineVehicleIn(BaseModel):
    plate: str = Field(..., min_length=2, max_length=24)
    vehicle_type: str = Field(..., min_length=1, max_length=64)
    baseline_tare_kg: float = Field(default=0.0, ge=0.0)
    trusted: bool = True


class PartyCreateIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    phone: str = Field(..., min_length=5, max_length=30)
    credit_limit_pkr: int = Field(default=50000, ge=0)
    notes: str = Field(default="", max_length=300)
    vehicles: list[InlineVehicleIn] = Field(default_factory=list)


class PartyUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    phone: str | None = Field(default=None, min_length=5, max_length=30)
    credit_limit_pkr: int | None = Field(default=None, ge=0)
    notes: str | None = Field(default=None, max_length=300)


class VehicleCreateIn(BaseModel):
    plate: str = Field(..., min_length=2, max_length=24)
    vehicle_type: str = Field(..., min_length=1, max_length=64)
    baseline_tare_kg: float = Field(default=0.0, ge=0.0)
    trusted: bool = True


class VehicleUpdateIn(BaseModel):
    plate: str | None = Field(default=None, min_length=2, max_length=24)
    vehicle_type: str | None = Field(default=None, min_length=1, max_length=64)
    baseline_tare_kg: float | None = Field(default=None, ge=0.0)
    trusted: bool | None = None


class PaymentIn(BaseModel):
    amount_pkr: int = Field(..., gt=0)
    note: str = Field(default="", max_length=200)


class RateItemIn(BaseModel):
    label_en: str = Field(..., min_length=1, max_length=80)
    label_roman: str = Field(..., min_length=1, max_length=80)
    label_ur: str = Field(..., min_length=1, max_length=80)
    first_weigh_pkr: int = Field(..., ge=0)
    second_weigh_pkr: int = Field(default=0, ge=0)
    night_surcharge_pkr: int = Field(default=0, ge=0)
    default_tare_kg: int = Field(default=0, ge=0)


class RatesReplaceIn(BaseModel):
    rates: dict[str, RateItemIn]


class SettingsPatchIn(BaseModel):
    name: str | None = None
    location: str | None = None
    night_start_hour: int | None = Field(default=None, ge=0, le=23)
    night_end_hour: int | None = Field(default=None, ge=0, le=23)
    auto_pass_night: bool | None = None
    active_shift_mode: Literal["AUTO", "NIGHT", "DAY"] | None = None
    min_confidence_pct: float | None = Field(default=None, ge=10.0, le=99.9)
    tare_drift_pct: float | None = Field(default=None, ge=1.0, le=50.0)


class ResolveWeighIn(BaseModel):
    action: Literal["APPROVE_KHATA", "MARK_CASH", "REJECT"]
    display_plate: str | None = None
    party_id: str | None = None
    vehicle_type: str | None = None
    add_vehicle_as_trusted: bool = False
    review_note: str = Field(default="", max_length=300)


class WhatsAppConfirmIn(BaseModel):
    lang: Literal["en", "roman", "ur"] = "roman"
    message: str = Field(..., min_length=1, max_length=4000)
    wa_url: str = Field(default="", max_length=5000)
