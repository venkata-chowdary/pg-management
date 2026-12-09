export default function robots() {
  return {
    rules: { userAgent: "*", allow: ["/", "/about", "/privacy", "/terms"], disallow: ["/overview", "/payments", "/tenants", "/settings", "/rent-history"] },
  };
}
