"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import CoachPanel from "../components/CoachPanel";
import { useQueryParam } from "@/lib/useToday";

export default function CoachPage() {
  const router = useRouter();
  const mode = useQueryParam("mode");
  const photo = useQueryParam("photo");
  const date = useQueryParam("date");
  // « Ma séance » vit dans l'onglet Séance
  useEffect(() => {
    if (mode === "seance") router.replace(`/seance?coach=seance${photo === "1" ? "&photo=1" : ""}${date ? `&date=${date}` : ""}`);
  }, [mode, photo, date, router]);
  if (mode === "seance") return null;
  return <CoachPanel />;
}
