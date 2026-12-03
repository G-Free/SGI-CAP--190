/** Reduz uma fotografia no navegador antes de a enviar para a base de dados. */

export const TIPOS_IMAGEM_PERMITIDOS = ["image/jpeg", "image/png", "image/webp"];
export const TAMANHO_MAX_ORIGINAL = 8 * 1024 * 1024; // 8 MB antes de reduzir
export const TAMANHO_MAX_FINAL = 150 * 1024; // ~150 KB em base64 (limite na BD: 200 000 caracteres)

export function validarFicheiroImagem(file: File): string | null {
  if (!TIPOS_IMAGEM_PERMITIDOS.includes(file.type)) return "Formato não suportado. Use JPEG, PNG ou WebP.";
  if (file.size > TAMANHO_MAX_ORIGINAL) return "A imagem excede 8 MB.";
  return null;
}

export async function reduzirImagem(file: File, ladoMax = 256, qualidade = 0.82): Promise<string> {
  const erro = validarFicheiroImagem(file);
  if (erro) throw new Error(erro);

  const bitmap = await createImageBitmap(file);
  const escala = Math.min(1, ladoMax / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * escala));
  const h = Math.max(1, Math.round(bitmap.height * escala));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível processar a imagem.");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();

  // Re-codificar em JPEG elimina metadados (EXIF/GPS) e conteúdo não-imagem.
  let q = qualidade;
  let dataUrl = canvas.toDataURL("image/jpeg", q);
  while (dataUrl.length > TAMANHO_MAX_FINAL && q > 0.4) {
    q -= 0.1;
    dataUrl = canvas.toDataURL("image/jpeg", q);
  }
  if (dataUrl.length > TAMANHO_MAX_FINAL) throw new Error("Não foi possível reduzir a imagem o suficiente.");
  return dataUrl;
}
