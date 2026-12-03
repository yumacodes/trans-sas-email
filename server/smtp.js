import nodemailer from 'nodemailer';

const builder = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'windows' });

export async function buildMessage(credentials, fields, inReplyTo) {
  const result = await builder.sendMail({
    from: credentials.email,
    to: fields.recipients,
    subject: fields.subject,
    text: fields.body,
    inReplyTo,
    references: inReplyTo,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return result.message;
}

export async function sendMessage(config, credentials, recipients, raw) {
  const transport = nodemailer.createTransport({
    ...config.smtp, auth: { user: credentials.email, pass: credentials.password },
    connectionTimeout: 8000, greetingTimeout: 5000, socketTimeout: 13000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  try {
    return await transport.sendMail({ envelope: { from: credentials.email, to: recipients }, raw });
  } finally {
    transport.close();
  }
}
