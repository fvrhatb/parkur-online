// Parkur Online kaldırma ekranı. Windows'taki "Kaldır" düğmesi burayı açar (kur.nsh); silme işini electron-builder'ın kaldırıcısı yapar.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using System.Windows.Shapes;
using Path = System.Windows.Shapes.Path;
using System.Net;

/// Kaldırma işi: kaldırıcıyı dışarıya kopyalayıp sessiz çalıştırır ki uygulama klasörü bütünüyle silinebilsin.
class Remove {
  public double Progress; public string Error; public bool Done; readonly string dir;
  public Remove(string d) { dir = d; }
  public static string Tool(string dir) { return System.IO.Path.Combine(dir, "Uninstall " + Data.Text("ad") + ".exe"); }
  static int Files(string d) { try { return Directory.EnumerateFiles(d, "*", SearchOption.AllDirectories).Count(); } catch { return 0; } }
  public void Start(bool wipe) { new Thread(() => { try { Run(wipe); } catch (Exception e) { Error = e.Message; } }) { IsBackground = true }.Start(); }
  void Run(bool wipe) {
    Directory.CreateDirectory(Data.Dir); var tool = System.IO.Path.Combine(Data.Dir, "kaldirici.exe"); File.Copy(Tool(dir), tool, true);
    int all = Math.Max(1, Files(dir)); Progress = 0.08;
    // _?= en sonda ve tırnaksız olmalı; böylece kaldırıcı iş bitene kadar bekletir
    using (var p = Process.Start(new ProcessStartInfo(tool, "/S /currentuser" + (wipe ? " --delete-app-data" : "") + " _?=" + dir) { UseShellExecute = false, WorkingDirectory = Data.Dir })) {
      var c = Stopwatch.StartNew();
      // Kaldırıcı önce oyunun kapanmasını bekler; o sırada çubuk yarıya kadar yavaşça ilerler, sonra silinen dosyaları sayar
      while (!p.WaitForExit(100)) Progress = Math.Max(Progress, Math.Max(0.5 - 0.42 * Math.Exp(-c.Elapsed.TotalSeconds / 4), 0.08 + 0.8 * (1 - Files(dir) / (double)all)));
      if (p.ExitCode != 0) { Error = "Kaldırma tamamlanamadı (kod " + p.ExitCode + "). Oyun açıksa kapatıp yeniden dene."; return; }
    }
    if (File.Exists(System.IO.Path.Combine(dir, Data.Text("ad") + ".exe"))) { Error = "Bazı dosyalar silinemedi. Oyunu kapatıp yeniden dene."; return; }
    // Güncelleyicinin sakladığı son kurulum dosyası (yaklaşık 110 MB)
    try { Directory.Delete(System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), Data.Text("klasor") + "-updater"), true); } catch { }
    Progress = 1; Done = true;
  }
  /// İsteğe bağlı neden: yalnızca seçilen kelime gider. İnternet yoksa sessizce geçilir.
  public static Thread Tell(string why) {
    var t = new Thread(() => {
      try {
        ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072; var site = Data.Text("site"); var r = (HttpWebRequest)WebRequest.Create(site + "/api/ayrilis");
        r.Method = "POST"; r.ContentType = "application/json"; r.Timeout = 4000; r.Headers["Origin"] = site; var b = System.Text.Encoding.UTF8.GetBytes("{\"neden\":\"" + why + "\"}");
        using (var s = r.GetRequestStream()) s.Write(b, 0, b.Length); using (r.GetResponse()) { }
      } catch { }
    }) { IsBackground = true }; t.Start(); return t;
  }
}

class Kaldir : Sahne {
  readonly string dir; readonly Canvas ask = new Canvas(); readonly Btn yes; readonly ToggleButton wipe; readonly List<ToggleButton> chips = new List<ToggleButton>(); Remove job; Thread told; double endAt;
  static readonly string[][] Why = { new[] { "yavas", "Yavaş çalıştı" }, new[] { "sikildim", "Sıkıldım" }, new[] { "yer", "Yer açıyorum" }, new[] { "tarayici", "Tarayıcıda oynayacağım" } };

  Kaldir(string d) : base("Parkur Online'ı kaldır", "uzgun", 260) {
    dir = d;
    Put(ask, new Label(big, 38, Brushes.White, "Gidiyor musun?") { Line = new Pen(new SolidColorBrush(Ink), 12) { LineJoin = PenLineJoin.Round } }, 0, 0);
    Put(ask, new Label(mid, 16, new SolidColorBrush(Ink), "İstersen nedenini seç"), 2, 56);
    double[][] at = { new[] { 0.0, 82, 134 }, new[] { 142.0, 82, 100 }, new[] { 0.0, 122, 138 }, new[] { 146.0, 122, 218 } };
    for (int i = 0; i < Why.Length; i++) Put(ask, Chip(Why[i][1], Why[i][0], at[i][2]), at[i][0], at[i][1]);
    // İki düğme eşit boyda: kalmak da gitmek de tek dokunuş
    yes = new Btn(big, "Kaldır", 26, 190, 58, Pink, C("#c9305f"), C("#2a0615")); yes.Click += (s, e) => Go();
    var no = new Btn(big, "Vazgeç", 26, 190, 58, Sun, C("#d99a00"), C("#2a1c00")) { IsCancel = true }; no.Click += (s, e) => Close();
    wipe = Check("Ayarlarımı da sil", false);
    Put(ask, yes, 0, 196); Put(ask, no, 206, 196); Put(ask, wipe, 424, 196); Put(ask, new Label(mid, 15, B("#e4dcf7"), "Hesabın, coinlerin ve kostümlerin sitede durur"), 424, 230);
    Put(root, ask, 38, 246); Front();
    CompositionTarget.Rendering += (s, e) => Tick();
    Loaded += (s, e) => { no.Focus(); Shot(n => { if (n == 2) chips[0].IsChecked = true; if (n == 4) Go(); }, () => job == null ? "" : job.Progress.ToString("0.00") + " " + job.Error); };
    Closing += (s, e) => { if (step == "sil") e.Cancel = true; };
  }
  /// Tek seçimlik neden; aynısına yeniden basınca seçim kalkar.
  ToggleButton Chip(string text, string id, double w) {
    var l = new Label(mid, 16, new SolidColorBrush(Ink), text) { HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
    var b = new Border { Width = w, Height = 34, CornerRadius = new CornerRadius(17), Background = Brushes.White, BorderBrush = Brushes.White, BorderThickness = new Thickness(3), Child = l };
    var c = new ToggleButton { Tag = id, Cursor = Cursors.Hand, Content = b, Template = new ControlTemplate(typeof(ToggleButton)) { VisualTree = new FrameworkElementFactory(typeof(ContentPresenter)) } }; AutomationProperties.SetName(c, text);
    c.Checked += (s, e) => { b.Background = new SolidColorBrush(Sun); b.BorderBrush = new SolidColorBrush(Ink); foreach (var o in chips) if (o != c) o.IsChecked = false; };
    c.Unchecked += (s, e) => { b.Background = b.BorderBrush = Brushes.White; }; chips.Add(c); return c;
  }
  void Go() {
    if (step == "sil" || step == "bitti") return;
    var why = chips.FirstOrDefault(c => c.IsChecked == true); if (why != null && told == null) told = Remove.Tell((string)why.Tag);
    step = "sil"; shown = 0; clock.Restart(); film.Play("veda"); Flash(); ask.Visibility = tip.Visibility = Visibility.Hidden; state.Text = "Kaldırılıyor"; pct.Text = "%0";
    state.Visibility = pct.Visibility = rail.Visibility = Visibility.Visible; job = new Remove(dir); job.Start(wipe.IsChecked == true);
  }
  void Tick() {
    if (step == "bitti") { if (clock.Elapsed.TotalSeconds > endAt) Close(); return; }
    if (step != "sil") return;
    Fill(job.Progress, job.Done);
    if (job.Error != null) {
      step = "hata"; film.Play("uzgun"); rail.Visibility = pct.Visibility = state.Visibility = Visibility.Hidden; ask.Visibility = Visibility.Visible; yes.Text = "Yeniden dene"; tip.Text = job.Error; tip.Visibility = Visibility.Visible; Canvas.SetTop(tip, H - 30);
    } else if (job.Done && shown == 1 && clock.Elapsed.TotalSeconds > 1.5) {
      step = "bitti"; endAt = clock.Elapsed.TotalSeconds + 3; rail.Visibility = pct.Visibility = Visibility.Hidden; state.Text = "Görüşürüz! Parkur hep burada"; Canvas.SetTop(state, H - 92);
    }
  }

  static bool Ours(string dir) { return File.Exists(Remove.Tool(dir)); }
  [STAThread] static void Main(string[] args) {
    var me = Assembly.GetExecutingAssembly().Location;
    if (args.Length < 2 || args[0] != "--kopya") {
      // Uygulama klasöründen açıldı: resources/Kaldir.exe
      var dir = System.IO.Path.GetDirectoryName(System.IO.Path.GetDirectoryName(me)); if (!Ours(dir)) return;
      if (args.Contains("/S")) { using (var p = Process.Start(Remove.Tool(dir), "/S /currentuser" + (args.Contains("--delete-app-data") ? " --delete-app-data" : ""))) p.WaitForExit(); return; }
      try {
        Directory.CreateDirectory(Data.Dir); var to = System.IO.Path.Combine(Data.Dir, "Kaldir.exe"); File.Copy(me, to);
        Process.Start(new ProcessStartInfo(to, "--kopya \"" + dir + "\"") { UseShellExecute = false, WorkingDirectory = Data.Dir });
      } catch { Process.Start(Remove.Tool(dir)); }   // ekran açılamazsa Windows'un düz kaldırıcısı
      return;
    }
    var app = args[1]; if (!Ours(app)) { Leave(me); return; }
    bool mine; using (var m = new Mutex(true, "Kaldir-" + Data.Text("klasor"), out mine)) {
      if (mine) try { var w = new Kaldir(app); new Application().Run(w); if (w.told != null) w.told.Join(2000); }
        catch (Exception e) { Fail("Kaldırma ekranı açılamadı:", e); if (Ours(app)) Process.Start(Remove.Tool(app)); }
        finally { Data.Clean(); }
    }
    Leave(me);
  }
  /// Geçici kopya kendini silemez; kapandıktan birkaç saniye sonra klasörü gider (virüs tarayıcı tutuyorsa yeniden denenir).
  static void Leave(string me) {
    var d = System.IO.Path.GetDirectoryName(me); if (!System.IO.Path.GetFileName(d).StartsWith("ParkurKur-")) return;
    try { Process.Start(new ProcessStartInfo("cmd.exe", "/d /c for /l %i in (1,1,15) do (ping -n 3 127.0.0.1 >nul & rmdir /s /q \"" + d + "\" 2>nul & if not exist \"" + d + "\" exit)") { UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = System.IO.Path.GetTempPath() }); } catch { }
  }
}
