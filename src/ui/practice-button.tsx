"use client";

import { useTransition } from "react";
import { givePractice } from "@/app/actions";

export function PracticeButton({ label, kind = "excel", className = "btn btn-quiet" }: { label: string; kind?: "excel" | "pdf" | "companies" | "paper"; className?: string }) {
  const [busy, start] = useTransition();
  return <button type="button" disabled={busy} onClick={() => start(() => givePractice(kind))} className={className}>{label}</button>;
}
