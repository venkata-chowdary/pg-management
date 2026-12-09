const supportWhatsapp = "918464062040";

export function whatsappLink(message: string) {
  return `https://wa.me/${supportWhatsapp}?text=${encodeURIComponent(message)}`;
}
