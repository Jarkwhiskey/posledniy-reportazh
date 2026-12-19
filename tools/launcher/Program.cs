// «Последний репортаж» — настольный лаунчер для Windows.
// Поднимает крошечный локальный HTTP-сервер (только 127.0.0.1) и открывает игру
// в отдельном окне Edge/Chrome без адресной строки и вкладок (режим --app).
// Нужен только .NET Framework 4.x, который уже есть в Windows 10/11.
// Сборка: tools\build-win.ps1 (csc.exe, без Visual Studio и без интернета).

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace PosledniyReportazh
{
    internal static class Program
    {
        private static string _root;
        private static TcpListener _listener;
        private static int _port;
        private static Process _browser;
        private static NotifyIcon _tray;
        private static string _url;

        private static readonly Dictionary<string, string> Mime =
            new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            {
                { ".html", "text/html; charset=utf-8" },
                { ".htm", "text/html; charset=utf-8" },
                { ".js", "text/javascript; charset=utf-8" },
                { ".css", "text/css; charset=utf-8" },
                { ".json", "application/json; charset=utf-8" },
                { ".webmanifest", "application/manifest+json; charset=utf-8" },
                { ".png", "image/png" },
                { ".jpg", "image/jpeg" },
                { ".jpeg", "image/jpeg" },
                { ".gif", "image/gif" },
                { ".svg", "image/svg+xml" },
                { ".ico", "image/x-icon" },
                { ".wasm", "application/wasm" },
                { ".mp3", "audio/mpeg" },
                { ".ogg", "audio/ogg" },
                { ".wav", "audio/wav" },
                { ".txt", "text/plain; charset=utf-8" },
                { ".md", "text/plain; charset=utf-8" }
            };

        [STAThread]
        private static void Main()
        {
            bool created;
            using (Mutex mutex = new Mutex(true, "PosledniyReportazhLauncher", out created))
            {
                if (!created)
                {
                    MessageBox.Show("«Последний репортаж» уже запущен.", "Последний репортаж",
                        MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }

                try
                {
                    _root = FindWwwRoot();
                    if (_root == null)
                    {
                        throw new DirectoryNotFoundException(
                            "Не найдена папка www с файлами игры (index.html). Распакуйте архив целиком.");
                    }

                    // Сначала пробуем постоянный порт: origin (127.0.0.1:порт) не меняется
                    // между запусками, поэтому настройки (громкость, чувствительность)
                    // и кэш service worker сохраняются. Если порт занят — берём свободный.
                    int[] preferred = new int[] { 17812, 17813, 17814, 17815, 17816, 17817, 17818, 17819 };
                    foreach (int candidate in preferred)
                    {
                        try
                        {
                            TcpListener probe = new TcpListener(IPAddress.Loopback, candidate);
                            probe.Start();
                            _listener = probe;
                            break;
                        }
                        catch
                        {
                            _listener = null;
                        }
                    }
                    if (_listener == null)
                    {
                        _listener = new TcpListener(IPAddress.Loopback, 0);
                        _listener.Start();
                    }
                    _port = ((IPEndPoint)_listener.LocalEndpoint).Port;
                    _url = "http://127.0.0.1:" + _port + "/index.html?desktop=1";

                    Thread accept = new Thread(AcceptLoop);
                    accept.IsBackground = true;
                    accept.Name = "www-server";
                    accept.Start();

                    Application.EnableVisualStyles();
                    Application.SetCompatibleTextRenderingDefault(false);

                    ShowTray();
                    _browser = LaunchBrowser(_url, true);
                    Application.Run(new ApplicationContext());
                }
                catch (Exception ex)
                {
                    Log(ex);
                    MessageBox.Show(
                        "Не удалось запустить игру.\n\n" + ex.Message +
                        "\n\nПопробуйте распаковать архив заново или запустите index.html в браузере.",
                        "Последний репортаж", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
                finally
                {
                    if (_tray != null)
                    {
                        try { _tray.Visible = false; _tray.Dispose(); } catch { }
                        _tray = null;
                    }
                    if (_listener != null)
                    {
                        try { _listener.Stop(); } catch { }
                    }
                }
            }
        }

        private static string FindWwwRoot()
        {
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string www = Path.Combine(baseDir, "www");
            if (File.Exists(Path.Combine(www, "index.html"))) return www;
            if (File.Exists(Path.Combine(baseDir, "index.html"))) return baseDir;
            return null;
        }

        private static string DataDir()
        {
            string dir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "PosledniyReportazh");
            try { Directory.CreateDirectory(dir); } catch { }
            return dir;
        }

        private static void Log(Exception ex)
        {
            try
            {
                File.AppendAllText(
                    Path.Combine(DataDir(), "launcher.log"),
                    "[" + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "] " + ex + "\r\n",
                    Encoding.UTF8);
            }
            catch { }
        }

        // ------------------------------------------------------------ трей
        private static void ShowTray()
        {
            Icon icon = null;
            try { icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            if (icon == null) icon = SystemIcons.Application;

            ContextMenuStrip menu = new ContextMenuStrip();
            menu.Items.Add("Открыть снова", null, delegate
            {
                try { LaunchBrowser(_url, false); } catch { }
            });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Выход", null, delegate { Application.Exit(); });

            _tray = new NotifyIcon();
            _tray.Icon = icon;
            _tray.Text = "Последний репортаж";
            _tray.ContextMenuStrip = menu;
            _tray.Visible = true;
            _tray.DoubleClick += delegate
            {
                try { LaunchBrowser(_url, false); } catch { }
            };
        }

        // ------------------------------------------------------------ браузер
        private static Process LaunchBrowser(string url, bool track)
        {
            string profile = Path.Combine(DataDir(), "browser-profile");
            try { Directory.CreateDirectory(profile); } catch { }

            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);

            string[] candidates = new string[]
            {
                Path.Combine(pf86, @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(pf, @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(local, @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(pf, @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(pf86, @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(local, @"Google\Chrome\Application\chrome.exe")
            };

            foreach (string exe in candidates)
            {
                if (!File.Exists(exe)) continue;
                string args =
                    "--app=\"" + url + "\"" +
                    " --user-data-dir=\"" + profile + "\"" +
                    " --window-size=1280,800" +
                    " --no-first-run --no-default-browser-check" +
                    " --disable-extensions --disable-features=Translate";
                ProcessStartInfo psi = new ProcessStartInfo(exe, args);
                psi.UseShellExecute = false;
                psi.WorkingDirectory = Path.GetDirectoryName(exe);
                Process p = Process.Start(psi);
                if (p == null) continue;
                if (track)
                {
                    p.EnableRaisingEvents = true;
                    p.Exited += delegate
                    {
                        try { Application.Exit(); } catch { }
                    };
                }
                return p;
            }

            // Edge/Chrome не найдены — открываем в браузере по умолчанию.
            // Сервер останется работать, пока лаунчер висит в трее.
            ProcessStartInfo fallback = new ProcessStartInfo(url);
            fallback.UseShellExecute = true;
            Process.Start(fallback);
            if (track && _tray != null)
            {
                try
                {
                    _tray.ShowBalloonTip(5000, "Последний репортаж",
                        "Игра открыта в браузере. Выход из лаунчера — через значок в трее.",
                        ToolTipIcon.Info);
                }
                catch { }
            }
            return null;
        }

        // ------------------------------------------------------------ HTTP-сервер
        private static void AcceptLoop()
        {
            while (true)
            {
                TcpClient client;
                try { client = _listener.AcceptTcpClient(); }
                catch { break; }
                try { client.NoDelay = true; } catch { }
                ThreadPool.QueueUserWorkItem(HandleClient, client);
            }
        }

        private static void HandleClient(object state)
        {
            TcpClient client = (TcpClient)state;
            try
            {
                client.ReceiveTimeout = 8000;
                client.SendTimeout = 8000;
                using (client)
                using (NetworkStream stream = client.GetStream())
                {
                    byte[] buf = new byte[16384];
                    int total = 0;
                    while (total < buf.Length)
                    {
                        int n = stream.Read(buf, total, buf.Length - total);
                        if (n <= 0) break;
                        total += n;
                        if (HeaderEnd(buf, total) >= 0) break;
                    }
                    if (total <= 0) return;

                    string head = Encoding.ASCII.GetString(buf, 0, total);
                    int lineEnd = head.IndexOf("\r\n", StringComparison.Ordinal);
                    string firstLine = lineEnd > 0 ? head.Substring(0, lineEnd) : head;
                    string[] parts = firstLine.Split(' ');
                    if (parts.Length < 2)
                    {
                        WriteText(stream, "400 Bad Request", "text/plain; charset=utf-8", "Bad request", false);
                        return;
                    }

                    string method = parts[0].ToUpperInvariant();
                    if (method != "GET" && method != "HEAD")
                    {
                        WriteText(stream, "405 Method Not Allowed", "text/plain; charset=utf-8", "Method not allowed", false);
                        return;
                    }

                    string rawTarget = parts[1];
                    int q = rawTarget.IndexOf('?');
                    if (q >= 0) rawTarget = rawTarget.Substring(0, q);
                    int hash = rawTarget.IndexOf('#');
                    if (hash >= 0) rawTarget = rawTarget.Substring(0, hash);

                    string rel;
                    try { rel = Uri.UnescapeDataString(rawTarget); }
                    catch { rel = rawTarget; }
                    rel = rel.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
                    if (rel.Length == 0) rel = "index.html";

                    string fullPath;
                    try { fullPath = Path.GetFullPath(Path.Combine(_root, rel)); }
                    catch { WriteText(stream, "400 Bad Request", "text/plain; charset=utf-8", "Bad request", method == "HEAD"); return; }

                    string rootFull = Path.GetFullPath(_root).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
                    if (!fullPath.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase))
                    {
                        WriteText(stream, "403 Forbidden", "text/plain; charset=utf-8", "Forbidden", method == "HEAD");
                        return;
                    }

                    if (Directory.Exists(fullPath))
                        fullPath = Path.Combine(fullPath, "index.html");

                    if (!File.Exists(fullPath))
                    {
                        WriteText(stream, "404 Not Found", "text/plain; charset=utf-8", "Not found", method == "HEAD");
                        return;
                    }

                    string ext = Path.GetExtension(fullPath);
                    string mime;
                    if (!Mime.TryGetValue(ext, out mime)) mime = "application/octet-stream";
                    byte[] body = File.ReadAllBytes(fullPath);

                    StringBuilder h = new StringBuilder();
                    h.Append("HTTP/1.1 200 OK\r\n");
                    h.Append("Content-Type: ").Append(mime).Append("\r\n");
                    h.Append("Content-Length: ").Append(body.Length).Append("\r\n");
                    h.Append("Cache-Control: no-store\r\n");
                    h.Append("X-Content-Type-Options: nosniff\r\n");
                    h.Append("Connection: close\r\n\r\n");
                    byte[] hb = Encoding.ASCII.GetBytes(h.ToString());
                    stream.Write(hb, 0, hb.Length);
                    if (method != "HEAD") stream.Write(body, 0, body.Length);
                    stream.Flush();
                }
            }
            catch
            {
                try { client.Close(); } catch { }
            }
        }

        private static int HeaderEnd(byte[] buf, int len)
        {
            for (int i = 0; i + 3 < len; i++)
            {
                if (buf[i] == 13 && buf[i + 1] == 10 && buf[i + 2] == 13 && buf[i + 3] == 10)
                    return i;
            }
            return -1;
        }

        private static void WriteText(NetworkStream stream, string status, string mime, string text, bool headOnly)
        {
            byte[] body = Encoding.UTF8.GetBytes(text);
            string h = "HTTP/1.1 " + status + "\r\nContent-Type: " + mime +
                       "\r\nContent-Length: " + body.Length +
                       "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n";
            byte[] hb = Encoding.ASCII.GetBytes(h);
            stream.Write(hb, 0, hb.Length);
            if (!headOnly) stream.Write(body, 0, body.Length);
            stream.Flush();
        }
    }
}
