export function waLink(phone: string | null | undefined, message: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/[^\d]/g, "");
  if (!digits) return null;
  if (digits.startsWith("00")) digits = digits.slice(2);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export const waMessages = {
  venta: (numero: number, total: number) =>
    `Hola, tu compra en rehoapp (Nota de venta #${numero}) es de $${Number(total).toFixed(2)}. ¡Gracias por tu compra!`,
  pedido: (numero: number, estado: string, total: number) =>
    `Hola, tu pedido #${numero} está "${estado}" por $${Number(total).toFixed(2)}. Te avisaremos cuando se entregue.`,
  entrega: (numero: number, estado: string, guia?: string | null) =>
    `Hola, tu entrega de la venta #${numero} está "${estado.replace("_", " ")}"${guia ? ` · Guía: ${guia}` : ""}. ¡Gracias!`,
};
