import { motion } from "motion/react";
import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { Nav } from "./components/Nav";
import { ErrorLine, Loading, Screen } from "./components/ui";
import { errorText } from "./lib/api";
import { useMe } from "./lib/queries";
import { applyTheme } from "./lib/theme";
import Checkin from "./pages/Checkin";
import Log from "./pages/Log";
import Plan from "./pages/Plan";
import RoutineForm from "./pages/RoutineForm";
import Routines from "./pages/Routines";
import Settings from "./pages/Settings";
import Today from "./pages/Today";
import Welcome from "./pages/Welcome";

export default function App() {
  const me = useMe();
  const location = useLocation();
  const theme = me.data?.settings?.theme ?? "system";

  useEffect(() => {
    applyTheme(theme);
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme(theme);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  if (me.isPending) return <Loading />;
  if (me.isError)
    return (
      <Screen title="ORDINEX">
        <ErrorLine text={errorText(me.error)} />
      </Screen>
    );

  // Onboarding until the settings row exists (D5); it resumes where it stopped.
  if (!me.data.onboarded && location.pathname !== "/welcome") return <Navigate to="/welcome" replace />;

  const fullScreen = location.pathname === "/welcome" || location.pathname === "/checkin";
  return (
    <div className={fullScreen ? "" : "md:pl-60"}>
      {/* A short fade on page change; no slide, so switching pages stays calm. */}
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
      >
        <Routes>
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/" element={<Today />} />
          <Route path="/checkin" element={<Checkin />} />
          <Route path="/log" element={<Log />} />
          <Route path="/routines" element={<Routines />} />
          <Route path="/routines/new" element={<RoutineForm />} />
          <Route path="/routines/:id" element={<RoutineForm />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </motion.div>
      {!fullScreen && <Nav name={me.data.settings?.name ?? ""} />}
    </div>
  );
}
