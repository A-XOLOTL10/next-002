import { readdir, readFile, stat } from "node:fs/promises"
import path from "node:path"
import { NextResponse, type NextRequest } from "next/server"
import { getSession } from "@/lib/auth"
import { createZip, type ZipEntry } from "@/lib/zip"

// Folders that are installed or generated, never part of the source.
const SKIP = new Set(["node_modules", ".expo", "dist", "web-build", "android", "ios", ".git"])
const MAX_BYTES = 25 * 1024 * 1024

async function collect(dir: string, base: string, out: ZipEntry[]): Promise<void> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name) || entry.name.endsWith(".log") || entry.name.startsWith(".env")) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) await collect(full, base, out)
    else if (entry.isFile()) out.push({ name: `devevent-scanner/${path.relative(base, full)}`, data: await readFile(full), modified: (await stat(full)).mtime })
  }
}

/**
 * GET /api/scanner-app/source: the DevEvent Scanner app's source code as a ZIP (the mobile/
 * folder, without installed packages), for building or changing the app. Signed-in accounts only.
 */
export async function GET(req: NextRequest) {
  // Not signed in: to the sign-in page, which lands on Settings (it links back to the download).
  if (!(await getSession())) return NextResponse.redirect(new URL("/host/login?next=/host/settings", req.url))
  try {
    const root = path.join(process.cwd(), "mobile")
    const files: ZipEntry[] = []
    await collect(root, root, files)
    if (files.length === 0) throw new Error("mobile/ is empty")
    const zip = createZip(files)
    if (zip.length > MAX_BYTES) throw new Error(`zip too large (${zip.length} bytes)`)
    return new NextResponse(new Uint8Array(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="devevent-scanner-app.zip"',
        "Cache-Control": "private, no-store",
      },
    })
  } catch (e) {
    console.error("Scanner app source download failed:", e)
    return NextResponse.json({ message: "The app source isn't available right now." }, { status: 500 })
  }
}
