// Recebe o diagnóstico do site e envia por e-mail (Resend):
// 1) para o Frigo, com todos os dados do lead e o PDF anexado
// 2) para o visitante, com o PDF anexado
// Variáveis de ambiente no Cloudflare Pages:
//   RESEND_API_KEY  chave da API do Resend (secreta)
//   LEAD_EMAIL      e-mail que recebe os leads
//   FROM_EMAIL      opcional, padrão "Frigo Jr <diagnostico@frigojr.com.br>"

const WHATSAPP = "5515991875005";

const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

async function send(env, payload) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
}

export async function onRequestPost({ request, env }) {
  if (!env.RESEND_API_KEY || !env.LEAD_EMAIL) return json({ ok: false, reason: "not_configured" }, 503);

  let b;
  try { b = await request.json(); } catch { return json({ ok: false, reason: "bad_request" }, 400); }

  const email = String(b.email || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !b.nome || !b.negocio) return json({ ok: false, reason: "invalid" }, 400);
  if (typeof b.pdf !== "string" || b.pdf.length > 3_000_000) return json({ ok: false, reason: "invalid_pdf" }, 400);

  const from = env.FROM_EMAIL || "Frigo Jr <diagnostico@frigojr.com.br>";
  const filename = String(b.filename || "diagnostico.pdf").replace(/[^a-zA-Z0-9._-]/g, "") || "diagnostico.pdf";
  const attachments = [{ filename, content: b.pdf }];
  const whatsDigits = String(b.whats || "").replace(/\D/g, "");
  const leadWa = whatsDigits ? `https://wa.me/55${whatsDigits.replace(/^55/, "")}` : "";

  const row = (k, v) => `<tr><td style="padding:6px 12px 6px 0;color:#5A6170;white-space:nowrap">${esc(k)}</td><td style="padding:6px 0;color:#15181E"><b>${v}</b></td></tr>`;
  const scores = (b.scores || []).map((s) => `<tr><td style="padding:4px 12px 4px 0">${esc(s.area)}</td><td style="padding:4px 0"><b>${esc(s.nota)}</b>/100</td></tr>`).join("");
  const told = (b.told || []).map((t) => `<li>${esc(t.dor)} <span style="color:#9C7A3E">(${esc(t.frequencia)})</span></li>`).join("");
  const pitch = (b.pitch || []).map((p) => `<p style="margin:0 0 10px">${esc(p)}</p>`).join("");

  const leadHtml = `
  <div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#15181E;max-width:640px">
    <h2 style="font-family:Georgia,serif;font-weight:normal;color:#0B1E3A;margin:0 0 6px">Novo diagnóstico: ${esc(b.negocio)}</h2>
    <p style="margin:0 0 6px;color:#5A6170">Nota geral <b style="color:#0B1E3A">${esc(b.total)}/100</b> · desafio: <b>${esc(b.challenge)}</b></p>
    <p style="margin:0 0 18px;color:#B23A2A"><b>O que está travando:</b> ${esc(b.gargalo)}</p>
    <table style="border-collapse:collapse;margin-bottom:18px">
      ${row("Tipo", esc(b.modo || "Já tem negócio"))}
      ${b.origem ? row("Origem", esc(b.origem)) : ""}
      ${row("Nome", esc(b.nome))}
      ${row("Negócio", esc(b.negocio))}
      ${b.segmento ? row("Segmento", esc(b.segmento)) : ""}
      ${b.instagram ? row("Instagram", `<a href="https://instagram.com/${esc(b.instagram)}">@${esc(b.instagram)}</a>`) : ""}
      ${row("WhatsApp", leadWa ? `<a href="${leadWa}">${esc(b.whats)}</a>` : esc(b.whats))}
      ${row("E-mail", `<a href="mailto:${esc(email)}">${esc(email)}</a>`)}
      ${b.cidade ? row("Cidade", esc(b.cidade)) : ""}
      ${b.equipe ? row("Equipe", esc(b.equipe)) : ""}
      ${b.faturamento ? row("Faturamento hoje", esc(b.faturamento)) : ""}
      ${b.perfil ? Object.entries({ invest:"Pode investir", tempo:"Tempo", oferta:"Quer vender", canal:"Clientes", skill:"Ponto forte", risco:"Como quer começar" }).map(([k, l]) => b.perfil[k] ? row(l, esc(b.perfil[k])) : "").join("") : ""}
      ${(b.modelos || []).length ? row("Modelos sugeridos", esc(b.modelos.join(", "))) : ""}

    </table>
    ${b.seis ? `<h3 style="font-family:Georgia,serif;font-weight:normal;color:#0B1E3A;margin:0 0 6px">O que gostaria que acontecesse em 6 meses</h3><p style="margin:0 0 18px;padding:12px 14px;background:#F1EDE4">${esc(b.seis)}</p>` : ""}
    ${b.resolver ? `<h3 style="font-family:Georgia,serif;font-weight:normal;color:#0B1E3A;margin:0 0 6px">O que precisa resolver (nas palavras dele)</h3><p style="margin:0 0 18px;padding:12px 14px;background:#F1EDE4">${esc(b.resolver)}</p>` : ""}
    <h3 style="font-family:Georgia,serif;font-weight:normal;color:#0B1E3A;margin:0 0 6px">Notas por área</h3>
    <table style="border-collapse:collapse;margin-bottom:18px">${scores}</table>
    ${told ? `<h3 style="font-family:Georgia,serif;font-weight:normal;color:#0B1E3A;margin:0 0 6px">Dores relatadas</h3><ul style="margin:0 0 18px;padding-left:18px">${told}</ul>` : ""}
    <h3 style="font-family:Georgia,serif;font-weight:normal;color:#0B1E3A;margin:0 0 6px">Prioridades e frentes</h3>
    <p style="margin:0 0 6px">${esc((b.prio || []).join(" e "))} → <b>${esc((b.path || []).join(" + "))}</b></p>
    <div style="margin:12px 0 0;padding:14px 16px;background:#F1EDE4">${pitch}</div>
    <p style="margin:18px 0 0;color:#5A6170;font-size:13px">O PDF que a pessoa recebeu está anexado.</p>
  </div>`;

  const first = String(b.nome).split(" ")[0];
  const talk = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Olá, Frigo! Recebi o diagnóstico 360° de ${b.negocio} (nota ${b.total}/100) e quero conversar sobre o resultado.`)}`;
  const visitorHtml = `
  <div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#15181E;max-width:600px">
    <h2 style="font-family:Georgia,serif;font-weight:normal;color:#0B1E3A;margin:0 0 12px">${esc(first)}, seu diagnóstico está aqui.</h2>
    <p>O diagnóstico 360° de <b>${esc(b.negocio)}</b> está anexado em PDF, com a nota de cada área, onde está o ganho e a minha recomendação.</p>
    <p>Diagnóstico mostra o caminho. Resultado vem de colocar a mão na massa. Se quiser, a gente conversa sobre o seu resultado e eu te mostro, na prática, por onde começar.</p>
    <p style="margin:24px 0"><a href="${talk}" style="background:#0B1E3A;color:#ffffff;text-decoration:none;padding:14px 22px;display:inline-block;font-weight:bold">Quero conversar sobre o meu diagnóstico</a></p>
    <p style="color:#5A6170">Frigo Jr<br>Advisor de negócios · <a href="https://frigojr.com.br" style="color:#0B1E3A">frigojr.com.br</a></p>
  </div>`;

  try {
    await send(env, {
      from, to: [env.LEAD_EMAIL], reply_to: email,
      subject: `Novo diagnóstico${b.modo === "Quer abrir um negócio" ? " (quer abrir)" : ""}: ${b.nome} | ${b.negocio} (${b.total}/100)`,
      html: leadHtml, attachments,
    });
  } catch (e) {
    return json({ ok: false, reason: "lead_failed", detail: String(e.message).slice(0, 300) }, 502);
  }
  try {
    await send(env, {
      from, to: [email], reply_to: env.LEAD_EMAIL,
      subject: `Seu diagnóstico 360°: ${b.negocio}`,
      html: visitorHtml, attachments,
    });
  } catch (e) {
    return json({ ok: true, visitor: false });
  }
  return json({ ok: true, visitor: true });
}
