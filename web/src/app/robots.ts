import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/dashboard/",
        "/admin",
        "/founding/",
        "/login",
        "/signup",
        "/forgot-password",
        "/onboarding",
        "/shop/",
        "/portal/",
      ],
    },
  };
}
