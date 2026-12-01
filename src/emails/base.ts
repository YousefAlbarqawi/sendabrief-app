/**
 * Shared email base layout.
 * Wraps content in a consistent branded shell.
 */

export function emailBase({
  preheader,
  content,
}: {
  preheader: string;
  content: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Sendabrief</title>
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Oxygen,sans-serif;-webkit-font-smoothing:antialiased;">

  <!-- Preheader (hidden preview text) -->
  <span style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${preheader}&nbsp;&zwnj;&hairsp;&hairsp;&hairsp;&hairsp;&hairsp;&hairsp;&hairsp;&hairsp;&hairsp;&hairsp;&hairsp;&hairsp;&hairsp;&hairsp;</span>

  <!-- Email wrapper -->
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#f1f5f9;padding:40px 16px;">
    <tr>
      <td align="center">
        <!-- Card -->
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:520px;background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;">

          <!-- Header bar -->
          <tr>
            <td style="background:#0f172a;padding:20px 32px;">
              <span style="font-size:15px;font-weight:700;color:#ffffff;letter-spacing:-.02em;text-decoration:none;">Sendabrief</span>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:36px 32px 32px;">
              ${content}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 32px 24px;border-top:1px solid #e2e8f0;">
              <p style="margin:0;font-size:12px;color:#94a3b8;line-height:1.6;">
                You're receiving this because you have an account at
                <a href="https://sendabrief.com" style="color:#64748b;text-decoration:none;">sendabrief.com</a>.
                Questions? Email us at
                <a href="mailto:support@sendabrief.com" style="color:#64748b;text-decoration:none;">support@sendabrief.com</a>.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>

</body>
</html>`;
}

/** Reusable primary CTA button */
export function emailButton(href: string, label: string): string {
  return `<a href="${href}" style="display:inline-block;background:#0f172a;color:#ffffff;text-decoration:none;padding:13px 28px;border-radius:8px;font-size:14px;font-weight:600;letter-spacing:-.01em;line-height:1;">${label}</a>`;
}

/** Muted helper text below a button */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function emailHelperLink(href: string, label?: string): string {
  return `<p style="margin:16px 0 0;font-size:12px;color:#94a3b8;">
  Or paste this link into your browser:<br>
  <a href="${href}" style="color:#64748b;word-break:break-all;">${href}</a>
</p>`;
}
