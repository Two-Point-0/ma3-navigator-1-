import Logo3 from "@/components/Logo3";
import { useLocation } from "wouter";
import SignInCard from "@/components/SignInCard";

export default function LoginPage() {
  const [, navigate] = useLocation();
  return <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "1.5rem", background: "var(--ink)" }}>
    <div style={{ fontFamily: "var(--font-display)", fontSize: "3.2rem", fontWeight: 900, marginBottom: 6 }}>Ma<span style={{ display: "inline-flex", marginLeft: 6, verticalAlign: "-4px" }}><Logo3 height={50} /></span></div>
    <p style={{ fontSize: ".66rem", color: "var(--muted2)", letterSpacing: ".22em", textTransform: "uppercase", marginBottom: "1.4rem" }}>Move · Market · Mirth</p>
    <SignInCard onDone={() => navigate("/")} />
  </div>;
}
