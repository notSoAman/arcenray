import { NextResponse } from "next/server";

export async function GET() {
  const raw = process.env.ANDROID_APP_LINK_SHA256_FINGERPRINTS ?? "";
  const fingerprints = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const body = fingerprints.length
    ? [
        {
          relation: ["delegate_permission/common.handle_all_urls"],
          target: {
            namespace: "android_app",
            package_name: "com.arcenray.mobile",
            sha256_cert_fingerprints: fingerprints,
          },
        },
      ]
    : [];

  return NextResponse.json(body, {
    headers: {
      "Cache-Control": "public, max-age=3600",
    },
  });
}
