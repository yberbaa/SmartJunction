import type { Metadata } from "next";
import type { ReactNode } from "react";
import "../../panel/panel.css";

export const metadata: Metadata = {
  title: "SmartJunction · Kavşak yoğunluk paneli",
  description: "Kavşak videosundan araç sayısı, yoğunluk ve önerilen yeşil süre.",
};

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="tr"><body>{children}</body></html>;
}
