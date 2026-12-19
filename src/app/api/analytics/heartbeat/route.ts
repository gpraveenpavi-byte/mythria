import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const heartbeatSchema = z.object({
  sessionId: z.string().min(8).max(80),
  path: z.string().max(250).default("/"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = heartbeatSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const user = await getCurrentUser(req);
    await prisma.activeVisitor.upsert({
      where: { sessionId: parsed.data.sessionId },
      update: {
        lastSeenAt: new Date(),
        currentPath: parsed.data.path,
        userId: user?.id ?? null,
      },
      create: {
        sessionId: parsed.data.sessionId,
        currentPath: parsed.data.path,
        userId: user?.id ?? null,
      },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
