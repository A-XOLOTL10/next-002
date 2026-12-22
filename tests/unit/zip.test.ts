import { describe, expect, it } from "vitest"
import { createZip } from "@/lib/zip"
import { readZip } from "../support/unzip"

// The "App source code (.zip)" download is built by lib/zip.ts.

describe("createZip (W-U5)", () => {
  it("round-trips several files, including folders and UTF-8 names", () => {
    const files = [
      { name: "devevent-scanner/package.json", data: Buffer.from('{"name":"devevent-scanner"}') },
      { name: "devevent-scanner/src/app/scan.tsx", data: Buffer.from("export default function Scan() {}\n".repeat(200)) },
      { name: "devevent-scanner/assets/café.txt", data: Buffer.from("ünïcödé") },
      { name: "devevent-scanner/empty.txt", data: Buffer.alloc(0) },
    ]
    const zip = createZip(files)
    expect(zip.subarray(0, 2).toString()).toBe("PK")
    const read = readZip(zip)
    expect([...read.keys()]).toEqual(files.map((f) => f.name))
    for (const file of files) expect(read.get(file.name)?.equals(file.data)).toBe(true)
  })

  it("compresses repetitive source code", () => {
    const data = Buffer.from("const a = 1\n".repeat(5000))
    expect(createZip([{ name: "a.ts", data }]).length).toBeLessThan(data.length / 10)
  })

  it("uses forward slashes in names", () => {
    const read = readZip(createZip([{ name: "src\\lib\\api.ts", data: Buffer.from("x") }]))
    expect([...read.keys()]).toEqual(["src/lib/api.ts"])
  })
})
