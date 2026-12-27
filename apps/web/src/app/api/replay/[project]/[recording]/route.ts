import { recordingEvents } from "@/server/analytics";
import { requireProject } from "@/server/session";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ project: string; recording: string }> },
) {
  const { project: slug, recording } = await params;
  const { project } = await requireProject(slug);
  const events = await recordingEvents({ projectId: project.id, recordingId: recording });
  return Response.json(events, { headers: { "Cache-Control": "no-store" } });
}
