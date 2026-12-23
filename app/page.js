export const dynamic = "force-dynamic";
export const revalidate = 0;

import ClientPage from "./ClientPage.jsx";
import ExoviewLab from "./ExoviewLab.jsx";

export default function Page({ searchParams }) {
  if (searchParams?.exoviewTest === "1") return <ExoviewLab />;
  // Server komponent jen předá klientskou stránku
  return <ClientPage />;
}
