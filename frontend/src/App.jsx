import React, { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { TRANSLATIONS } from "./i18n";
import Sidebar from "./components/Sidebar";
import TopBar from "./components/TopBar";
import LiveKantaPage from "./components/LiveKantaPage";
import ReviewQueuePage from "./components/ReviewQueuePage";
import ParchisPage from "./components/ParchisPage";
import KhataPage from "./components/KhataPage";
import RateListPage from "./components/RateListPage";
import BayDisplayPage from "./components/BayDisplayPage";
import VerifyParchiPage from "./components/VerifyParchiPage";
import SettingsModal from "./components/SettingsModal";

export default function App() {
  const path = window.location.pathname;
  if (path.startsWith("/bay-display")) {
    return <BayDisplayPage />;
  }
  if (path.startsWith("/verify/")) {
    const ticketId = decodeURIComponent(path.replace("/verify/", "").replace(/\/$/, ""));
    return <VerifyParchiPage ticketId={ticketId} />;
  }

  return <MainConsole />;
}

function MainConsole() {
  const [lang, setLang] = useState("en");
  const [activeTab, setActiveTab] = useState("live");
  const [kantas, setKantas] = useState([]);
  const [selectedKantaId, setSelectedKantaId] = useState("KNT-01");
  const [settings, setSettings] = useState(null);
  const [partiesData, setPartiesData] = useState({ parties: [], kpis: {} });
  const [events, setEvents] = useState([]);
  const [awsHealth, setAwsHealth] = useState(null);
  const [showSettings, setShowSettings] = useState(false);

  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("kanta_offline_queue") || "[]");
    } catch {
      return [];
    }
  });

  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;

  useEffect(() => {
    document.documentElement.dir = lang === "ur" ? "rtl" : "ltr";
    document.documentElement.lang = lang === "ur" ? "ur" : "en";
  }, [lang]);

  useEffect(() => {
    localStorage.setItem("kanta_offline_queue", JSON.stringify(offlineQueue));
  }, [offlineQueue]);

  const loadKantaData = useCallback(async (kid) => {
    const [s, p, ev] = await Promise.all([
      api.getSettings(kid),
      api.listParties(kid),
      api.listWeighEvents(kid),
    ]);
    setSettings(s);
    setPartiesData(p);
    setEvents(ev);
  }, []);

  useEffect(() => {
    api.health().then(setAwsHealth).catch(() => {});
    api.listKantas().then((list) => {
      setKantas(list);
      if (list.length > 0) {
        setSelectedKantaId(list[0].kanta_id);
      }
    });
  }, []);

  useEffect(() => {
    if (selectedKantaId) {
      loadKantaData(selectedKantaId);
    }
  }, [selectedKantaId, loadKantaData]);

  const handleToggleShift = async () => {
    if (!settings) return;
    const nextShift = settings.current_shift === "NIGHT" ? "DAY" : "NIGHT";
    await api.patchSettings(selectedKantaId, { active_shift_mode: nextShift });
    loadKantaData(selectedKantaId);
  };

  const handleAddOffline = (item) => {
    setOfflineQueue((prev) => [...prev, item]);
  };

  const handleSyncOffline = async () => {
    const remaining = [...offlineQueue];
    for (const item of remaining) {
      const resp = await fetch(item.dataUrl);
      const blob = await resp.blob();
      const fd = new FormData();
      fd.append("image", blob, item.filename || "offline.jpg");
      fd.append("weight_kg", String(item.weight_kg));
      fd.append("mode", item.mode);
      fd.append("commodity", item.commodity);
      fd.append("source", "offline_sync");
      fd.append("client_event_id", item.client_event_id);
      await api.weighVehicle(item.kanta_id, fd);
    }
    setOfflineQueue([]);
    setOfflineMode(false);
    loadKantaData(selectedKantaId);
  };

  const pendingCount = events.filter((e) => e.status === "PENDING_REVIEW").length;

  return (
    <div className="min-h-screen bg-[#090d12] text-slate-100 flex flex-col lg:flex-row">
      <Sidebar
        kantas={kantas}
        selectedKantaId={selectedKantaId}
        onSelectKanta={setSelectedKantaId}
        settings={settings}
        onToggleShift={handleToggleShift}
        onOpenSettings={() => setShowSettings(true)}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        pendingCount={pendingCount}
        t={t}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          title={t.tabs[activeTab]}
          lang={lang}
          onChangeLang={setLang}
          selectedKantaId={selectedKantaId}
          awsHealth={awsHealth}
          t={t}
        />

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">
          {activeTab === "live" && (
            <LiveKantaPage
              kantaId={selectedKantaId}
              settings={settings}
              lang={lang}
              t={t}
              offlineMode={offlineMode}
              offlineQueue={offlineQueue}
              onAddOffline={handleAddOffline}
              onSyncOffline={handleSyncOffline}
              onWeighComplete={() => loadKantaData(selectedKantaId)}
              onOpenReview={() => setActiveTab("review")}
            />
          )}

          {activeTab === "review" && (
            <ReviewQueuePage
              kantaId={selectedKantaId}
              events={events}
              parties={partiesData.parties}
              settings={settings}
              lang={lang}
              t={t}
              onRefresh={() => loadKantaData(selectedKantaId)}
            />
          )}

          {activeTab === "parchis" && (
            <ParchisPage events={events} settings={settings} t={t} />
          )}

          {activeTab === "khata" && (
            <KhataPage
              kantaId={selectedKantaId}
              partiesData={partiesData}
              events={events}
              settings={settings}
              lang={lang}
              t={t}
              onRefresh={() => loadKantaData(selectedKantaId)}
            />
          )}

          {activeTab === "rates" && (
            <RateListPage
              kantaId={selectedKantaId}
              settings={settings}
              t={t}
              onSaved={() => loadKantaData(selectedKantaId)}
            />
          )}
        </main>
      </div>

      {showSettings && (
        <SettingsModal
          kantaId={selectedKantaId}
          settings={settings}
          offlineMode={offlineMode}
          onToggleOfflineMode={setOfflineMode}
          onClose={() => setShowSettings(false)}
          onSaved={() => loadKantaData(selectedKantaId)}
        />
      )}
    </div>
  );
}
