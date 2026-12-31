import { session } from "@/app/session";
import { Tabs } from "@/ui/chrome";

/** The menu of the settings stays where it is; only the page under it changes. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  return <><Tabs lang={(await session()).lang} />{children}</>;
}
