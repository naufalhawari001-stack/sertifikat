import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
// The old service-account key was committed publicly and must be revoked.
// No invented analytics numbers or hardcoded credentials in the migration build.
export async function GET() {
  return NextResponse.json({error:"Analytics belum dikonfigurasi."},{status:503,headers:{"Cache-Control":"no-store"}});
}
