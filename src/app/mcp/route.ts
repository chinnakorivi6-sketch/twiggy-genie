import { mcpHandler } from "@/lib/mcpServer";
import { timingSafeEqual } from "node:crypto";


function authenticated(request: Request): boolean {
  const configured = process.env.MCP_BEARER_TOKEN;
  if (!configured || configured.length < 32) return false;

  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);

  if (!match) return false;

  const supplied = Buffer.from(match[1], "utf8");
  const expected = Buffer.from(configured, "utf8");

  return (
    supplied.length === expected.length &&
    timingSafeEqual(supplied, expected)
  );
}

async function handle(request: Request): Promise<Response> {
  if (!process.env.MCP_BEARER_TOKEN) {
    return Response.json(
      { error: "MCP authentication is not configured" },
      { status: 503 }
    );
  }

  if (!authenticated(request)) {
    return Response.json(
      { error: "Unauthorized" },
      {
        status: 401,
        headers: {
          "WWW-Authenticate": 'Bearer realm="Twiggy Genie MCP"'
        }
      }
    );
  }

  try {
    return await mcpHandler.fetch(request);
  } catch (error) {
    console.error("MCP request failed:", error);
    return Response.json(
      { error: "MCP request failed" },
      { status: 500 }
    );
  }
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;