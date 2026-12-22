import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/display";
import { topicText, visibleTopics } from "@/lib/help/visible";
import { HelpIndex } from "./help-index";

export const metadata = { title: "Aide — Octopus" };

export default async function HelpPage() {
  const user = await requireUser();
  const topics = visibleTopics(user).map((t) => ({ id: t.id, title: t.title, summary: t.summary, kind: t.kind, area: t.area, text: topicText(t) }));
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Aide et guide d'utilisation" description="Comprendre Octopus, le paramétrer, et l'aide de chaque écran." />
      <HelpIndex topics={topics} />
    </div>
  );
}
