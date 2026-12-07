import { NextResponse } from "next/server";
import { authorize } from "@/lib/rbac";
import { uploadAvatar } from "@/lib/storage";

export async function POST(req) {
  try {
    const { session, response: authResponse } = await authorize({ allowUnapproved: true });
    if (authResponse) return authResponse;

    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    // Get the form data
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file) {
      return NextResponse.json(
        { error: "No file provided" },
        { status: 400 }
      );
    }

    // Validate file type
    const allowedTypes = ["image/jpeg", "image/png", "image/jpg", "image/webp", "image/gif"];
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: "Invalid file type. Only JPEG, PNG, WebP, and GIF images are allowed" },
        { status: 400 }
      );
    }

    // Validate file size (5MB max)
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json(
        { error: "File size exceeds 5MB limit" },
        { status: 400 }
      );
    }

    // Convert file to buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Get user ID from session
    const userId = session.user.id;

    // Upload to GCS
    const result = await uploadAvatar(
      buffer,
      file.name,
      file.type,
      userId
    );

    return NextResponse.json(
      {
        message: "Image uploaded successfully",
        url: result.url,
        filename: result.filename,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to upload image" },
      { status: 500 }
    );
  }
}
