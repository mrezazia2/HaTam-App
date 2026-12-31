"use client";

import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
// The site-only fallback must not join the normal web-app startup dependency chain.
const HomeExperience = dynamic(()=>import("../Experience").then(module=>module.HomeExperience));
const HatamClient = dynamic(()=>import("../HatamClient"));

export default function HatamWebApp() {
  // Guard the two independent experiences against a Vinext route-manifest
  // collision observed in production when both `/` and `/app` are present.
  const pathname = usePathname();
  if (pathname === "/") return <HomeExperience />;
  return <div className="mobile-route"><HatamClient /></div>;
}
