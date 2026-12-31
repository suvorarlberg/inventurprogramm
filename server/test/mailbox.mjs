// Kleines Test-Postfach: nimmt E-Mails per SMTP an und merkt sie sich, statt sie zuzustellen.
import net from "node:net";

function decode(raw) {
  // Quoted-printable und Base64 lesbar machen, damit man nach Text und Links suchen kann
  return raw
    .split(/\r\n--[^\r\n]+/)
    .map((part) => {
      const split = part.indexOf("\r\n\r\n");
      if (split < 0) return part;
      const head = part.slice(0, split);
      const body = part.slice(split + 4);
      if (/base64/i.test(head)) return Buffer.from(body.replace(/\s/g, ""), "base64").toString("utf8");
      if (!/quoted-printable/i.test(head)) return body;
      const bytes = body
        .replace(/=\r\n/g, "")
        .replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
      return Buffer.from(bytes, "latin1").toString("utf8");
    })
    .join("\n");
}

export async function startMailbox(port = 0) {
  const mails = [];
  let read = 0;
  const server = net.createServer((socket) => {
    let buffer = "";
    let inData = false;
    let to = [];
    socket.setEncoding("latin1");
    socket.on("error", () => {});
    socket.write("220 test\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk;
      for (;;) {
        if (inData) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end < 0) return;
          mails.push({ to, text: decode(buffer.slice(0, end)) });
          buffer = buffer.slice(end + 5);
          inData = false;
          to = [];
          socket.write("250 ok\r\n");
          continue;
        }
        const end = buffer.indexOf("\r\n");
        if (end < 0) return;
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const rcpt = /^RCPT TO:<([^>]+)>/i.exec(line);
        if (rcpt) to.push(rcpt[1]);
        if (/^DATA/i.test(line)) {
          inData = true;
          socket.write("354 los\r\n");
        } else if (/^QUIT/i.test(line)) {
          socket.end("221 bye\r\n");
        } else {
          socket.write("250 ok\r\n");
        }
      }
    });
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  return {
    port: server.address().port,
    mails,
    /** Die nächste noch nicht gelesene E-Mail, wartet bis zu 5 Sekunden */
    async next() {
      for (let i = 0; i < 100 && mails.length <= read; i++) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      if (mails.length <= read) throw new Error("Keine E-Mail angekommen");
      return mails[read++];
    },
    close: () => server.close(),
  };
}
