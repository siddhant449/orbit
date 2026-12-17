import { createMcpEndpoint } from "@/lib/mcp/handler";
import { connectorOffResponse } from "@/lib/mcp/gate";

// Authenticated by the bearer token (a Clerk OAuth access token) inside the handler, not by the session middleware.
export const maxDuration = 60;

const endpoint = createMcpEndpoint();
const handler = (req: Request) => connectorOffResponse() ?? endpoint(req);
export { handler as GET, handler as POST, handler as DELETE };
