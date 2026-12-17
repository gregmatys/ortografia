<?php
declare(strict_types=1);
namespace Orto;

function parentLoginMail(string $code, string $origin, string $link): array {
    $signinUrl = $origin.'/rodzic.html#logowanie='.$link;
    $browser = 'Na innym urządzeniu porównaj numer na obu ekranach i potwierdź logowanie.';
    $instruction = 'Możesz też wpisać ten kod w formularzu „Dla rodzica”.';
    $expiry = 'Wystarczy użyć linku lub kodu. Oba są ważne przez 10 minut.';
    $ignore = 'Jeśli wiadomość przyszła niespodziewanie, możesz ją zignorować.';
    $year = date('Y');
    $credits = "© $year Grzegorz Matyszewski. Quiz powstał z udziałem GPT.";
    $plain = <<<TEXT
    OrtoLama
    Logowanie do OrtoLamy

    Zaloguj się
    $signinUrl
    $browser

    $instruction

    $code

    $expiry

    $ignore

    OrtoLama · $origin/
    Prywatność · $origin/prywatnosc.html
    $credits
    TEXT;

    $site = htmlspecialchars($origin, ENT_QUOTES, 'UTF-8');
    $buttonUrl = htmlspecialchars($signinUrl, ENT_QUOTES, 'UTF-8');
    $digits = htmlspecialchars($code, ENT_QUOTES, 'UTF-8');
    $html = <<<HTML
    <!doctype html>
    <html lang="pl">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>OrtoLama · Kod logowania</title>
    </head>
    <body style="margin:0;padding:0;background-color:#f2ebff;color:#2f2043;font-family:Arial,Helvetica,sans-serif;">
      <div style="display:none;max-height:0;max-width:0;overflow:hidden;mso-hide:all;">
        Link i kod do sekcji „Dla rodzica”. Ważne przez 10 minut.
      </div>
      <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#f2ebff">
        <tr><td align="center" style="padding:24px 12px;">
          <!--[if mso]><table role="presentation" width="512" border="0" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
          <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"
                 style="max-width:512px;font-family:Arial,Helvetica,sans-serif;">
            <tr>
              <td bgcolor="#4a366d" style="padding:8px 14px;border-radius:20px 20px 0 0;border-bottom:4px solid #392952;">
                <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
                  <tr>
                    <td align="center" valign="middle" width="50" height="76">
                      <img src="$site/family/kropka-chustka-mail.png?v=2" alt="Kropka w chustce" width="50" height="76"
                           style="display:block;width:50px;height:76px;border:0;color:#fff8f1;font-size:10px;line-height:14px;">
                    </td>
                    <td valign="middle" style="padding-left:9px;">
                      <img src="$site/family/ortolama-fredoka-mail.png" alt="OrtoLama" width="124" height="32"
                           style="display:block;width:124px;height:32px;border:0;color:#fff8f1;font-family:Arial,Helvetica,sans-serif;
                                  font-size:24px;font-weight:bold;line-height:32px;">
                    </td>
                    <td align="right" valign="middle" style="padding-left:4px;">
                      <img src="$site/family/karty-mail.png" alt="ó, ś i ż" width="72" height="42"
                           style="display:block;width:72px;height:42px;border:0;color:#fff8f1;font-size:12px;line-height:18px;">
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td align="center" bgcolor="#fff9e8" style="padding:30px 20px 24px;color:#2f2043;">
                <h1 style="margin:0 0 16px;font-size:30px;font-weight:bold;line-height:36px;">Logowanie do OrtoLamy</h1>
                <table role="presentation" align="center" border="0" cellpadding="0" cellspacing="0">
                  <tr>
                    <td align="center" bgcolor="#513584" style="border-radius:11px;border-bottom:4px solid #392952;">
                      <a href="$buttonUrl" style="display:inline-block;padding:0 28px;border-radius:11px;
                         background-color:#513584;color:#fff8f1;font-size:17px;font-weight:bold;line-height:46px;
                         text-decoration:none;">Zaloguj się</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:12px 0 20px;color:#514366;font-size:13px;line-height:19px;">$browser</p>
                <p style="margin:0 0 12px;font-size:16px;line-height:24px;">$instruction</p>
                <table role="presentation" align="center" width="224" border="0" cellpadding="0" cellspacing="0"
                       style="width:224px;max-width:100%;">
                  <tr>
                    <td align="center" bgcolor="#dcc5ff"
                        style="padding:9px 0;border:1px solid #a180d4;border-bottom-width:5px;border-radius:13px;
                               color:#2f2043;font-size:39px;font-weight:bold;line-height:51px;
                               letter-spacing:5px;text-indent:5px;font-variant-numeric:tabular-nums;white-space:nowrap;">$digits</td>
                  </tr>
                </table>
                <p style="margin:19px 0 0;color:#514366;font-size:14px;line-height:21px;">$expiry</p>
              </td>
            </tr>
            <tr>
              <td align="center" bgcolor="#faf5ff"
                  style="padding:17px 20px 20px;border-top:1px solid #e1d4f3;border-radius:0 0 20px 20px;
                         color:#514366;font-size:13px;line-height:19px;">
                <p style="margin:0 0 10px;">$ignore</p>
                <p style="margin:0 0 6px;">
                  <a href="$site/" style="color:#503382;text-decoration:underline;font-weight:bold;">OrtoLama</a>
                  <span aria-hidden="true"> · </span>
                  <a href="$site/prywatnosc.html" style="color:#503382;text-decoration:underline;font-weight:bold;">Prywatność</a>
                </p>
                <p style="margin:0;">$credits</p>
              </td>
            </tr>
          </table>
          <!--[if mso]></td></tr></table><![endif]-->
        </td></tr>
      </table>
    </body>
    </html>
    HTML;

    return [$plain, $html];
}

function sendParentLoginMail(string $email, string $code, string $link): bool {
    $sender = familySender();
    [$plain, $html] = parentLoginMail($code, config()['origin'], $link);
    $boundary = 'ortolama-'.bin2hex(random_bytes(16));
    $body = implode("\r\n", [
        '--'.$boundary,
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: quoted-printable',
        '',
        quoted_printable_encode(str_replace("\n", "\r\n", $plain)),
        '--'.$boundary,
        'Content-Type: text/html; charset=UTF-8',
        'Content-Transfer-Encoding: quoted-printable',
        '',
        quoted_printable_encode(str_replace("\n", "\r\n", $html)),
        '--'.$boundary.'--',
        '',
    ]);

    return mail($email, 'OrtoLama - kod logowania', $body, [
        'From' => 'OrtoLama <'.$sender.'>',
        'MIME-Version' => '1.0',
        'Content-Type' => 'multipart/alternative; boundary="'.$boundary.'"',
    ]);
}
