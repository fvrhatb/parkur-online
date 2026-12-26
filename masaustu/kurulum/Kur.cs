// Parkur Online kurulum ekranı. Asıl kurulumu içindeki NSIS paketi yapar (güncellemelerle aynı dosya); burası yalnızca yüzüdür.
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

/// Kurulum işi: paketi açar, sessiz çalıştırır, ilerlemeyi yazılan baytlardan okur.
class Job {
  public double Progress; public string Error; public bool Done; public string Exe;
  public static string Target { get { return System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", Data.Text("klasor"), Data.Text("ad") + ".exe"); } }
  static long Size(string dir) { long n = 0; try { foreach (var f in new DirectoryInfo(dir).EnumerateFiles("*", SearchOption.AllDirectories)) try { n += f.Length; } catch { } } catch { } return n; }
  public void Start(bool shortcut) { new Thread(() => { try { Run(shortcut); } catch (Exception e) { Error = e.Message; } }) { IsBackground = true }.Start(); }
  /// Daha önce kısayolsuz kurulduysa paket yeniden koymaz; kutu işaretliyse burada konur. Kaldırıcı aynı adı siler.
  static void Link() {
    var to = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Data.Text("ad") + ".lnk"); if (File.Exists(to)) return;
    var t = Type.GetTypeFromProgID("WScript.Shell"); var sh = Activator.CreateInstance(t); var l = t.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, sh, new object[] { to });
    Action<string, string> set = (k, v) => l.GetType().InvokeMember(k, BindingFlags.SetProperty, null, l, new object[] { v });
    set("TargetPath", Target); set("WorkingDirectory", System.IO.Path.GetDirectoryName(Target)); l.GetType().InvokeMember("Save", BindingFlags.InvokeMethod, null, l, null);
  }
  void Run(bool shortcut) {
#if DENEME
    if (Environment.GetEnvironmentVariable("PARKUR_KUR_HATA") != null) { Thread.Sleep(1500); Error = "Kurulum tamamlanamadı (kod 2). Oyun açıksa kapatıp yeniden dene."; return; }
#endif
    long total = long.Parse(Data.Text("boyut")); var root = System.IO.Path.GetDirectoryName(Target); var free = new DriveInfo(System.IO.Path.GetPathRoot(root)).AvailableFreeSpace;
    if (free < total * 2.6) { Error = "Diskte yeterli yer yok. Yaklaşık " + Math.Ceiling(total * 2.6 / 1e9 * 10) / 10 + " GB boş alan gerekiyor."; return; }
    var file = Data.Extract("paket", "ParkurOnline.exe", p => Progress = p * 0.12);
    var tmp = System.IO.Path.Combine(Data.Dir, "t"); Directory.CreateDirectory(tmp);
    var i = new ProcessStartInfo(file, "/S" + (shortcut ? "" : " --no-desktop-shortcut")) { UseShellExecute = false }; i.EnvironmentVariables["TEMP"] = tmp; i.EnvironmentVariables["TMP"] = tmp;
    using (var p = Process.Start(i)) {
      double top = 0.12;
      while (!p.WaitForExit(120)) {
        // Paket önce geçici klasöre açılır, sonra yerine kopyalanır
        double k = Math.Min(1, Size(tmp) / (double)total), c = k > 0.9 ? Math.Min(1, Size(root) / (double)total) : 0;
        top = Math.Max(top, 0.12 + 0.5 * k + 0.36 * c); Progress = top;
      }
      if (p.ExitCode != 0) { Error = "Kurulum tamamlanamadı (kod " + p.ExitCode + "). Oyun açıksa kapatıp yeniden dene."; return; }
    }
    if (!File.Exists(Target)) { Error = "Dosyalar yerine yazılamadı. Virüs programın engellemiş olabilir."; return; }
    if (shortcut) try { Link(); } catch { }
    Exe = Target; Progress = 1; Done = true;
  }
}

class Kur : Sahne {
  readonly Btn go; readonly ToggleButton cut; readonly Canvas first = new Canvas(); Job job; int tipAt = -1;
  readonly string[] tips = { "Karakterler ısınıyor", "İlk açılışta bilgisayarını tanıyıp görüntüyü sana göre ayarlayacağız", "Arkadaşlarını tek bağlantıyla odana çağırabilirsin", "F12 ekran görüntüsü alır, F11 tam ekrana geçer", "Google ile girersen DJ kulaklığı hediye", "Yalnızsan botlar odayı doldurur" };

  Kur() : base("Parkur Online Kurulumu", "bekle", 210) {
    go = new Btn(big, "Kur ve oyna", 30, 290, 66, Pink, C("#c9305f"), C("#2a0615")); go.Click += (s, e) => Go(); go.IsDefault = true;
    Put(root, go, 38, H - 112); cut = Check("Masaüstüne kısayol koy", true);
    Put(first, cut, 0, 0); Put(first, new Label(mid, 15, B("#e4dcf7"), Data.Text("surum") + " sürümü, yönetici izni istemez"), 0, 34); Put(root, first, 352, H - 104);
    Front();
    if (File.Exists(Job.Target)) { try { go.Text = new Version(FileVersionInfo.GetVersionInfo(Job.Target).FileVersion) < new Version(Data.Text("surum")) ? "Güncelle ve oyna" : "Yeniden kur"; } catch { } }
    CompositionTarget.Rendering += (s, e) => Tick();
    int end = 0; Loaded += (s, e) => { go.Focus(); Shot(n => { if (n == 3) Go(); if (step == "bitti" && ++end == 2) Close(); }, () => job == null ? "" : job.Progress.ToString("0.00") + " " + job.Error); };
    Closing += (s, e) => { if (step == "kur" && job != null && job.Error == null && !job.Done) { e.Cancel = true; state.Text = "Az kaldı, bitince kapanır"; } };
  }
  void Go() {
    if (step == "bitti") { Open(job.Exe); Close(); return; }
    if (step == "web") { Open(Data.Text("site")); Close(); return; }
    if (step == "kur") return;
    step = "kur"; shown = 0; tipAt = -1; film.Play("kos"); Flash(); clock.Restart(); go.Visibility = first.Visibility = Visibility.Hidden; state.Text = "Kuruluyor"; pct.Text = "%0";
    state.Visibility = pct.Visibility = rail.Visibility = tip.Visibility = Visibility.Visible;
    job = new Job(); job.Start(cut.IsChecked == true);
  }
  void Tick() {
    if (step != "kur") return;
    Fill(job.Progress, job.Done);
    int t = (int)(clock.Elapsed.TotalSeconds / 3.6) % tips.Length; if (t != tipAt) { tipAt = t; tip.Text = tips[t]; tip.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(350))); }
    if (job.Error != null) {
      step = "hata"; film.Play("bekle"); rail.Visibility = pct.Visibility = tip.Visibility = Visibility.Hidden; state.Visibility = Visibility.Hidden;
      go.Text = "Yeniden dene"; go.Visibility = Visibility.Visible; tip.Text = job.Error; tip.Visibility = Visibility.Visible; Canvas.SetTop(tip, H - 146); go.Focus();
    } else if (job.Done && shown == 1 && clock.Elapsed.TotalSeconds > 2.5) {
      step = "bitti"; film.Play("son"); Flash(); rail.Visibility = pct.Visibility = tip.Visibility = Visibility.Hidden; state.Text = "Hazır! Parkur seni bekliyor"; Canvas.SetTop(state, H - 164); go.Text = "Oyna"; go.Visibility = Visibility.Visible; go.Focus(); Activate();
    }
  }
  [STAThread] static void Main() {
    bool mine; using (var m = new Mutex(true, "Kur-" + Data.Text("klasor"), out mine)) {
      if (!mine) return;
      try {
        if (!Environment.Is64BitOperatingSystem || Environment.OSVersion.Version.Major < 6) { MessageBox.Show("Parkur Online 64 bit Windows 10 ya da 11 ister. Oyunu tarayıcıda oynayabilirsin:\n" + Data.Text("site"), "Parkur Online"); return; }
        new Application().Run(new Kur());
      }
      catch (Exception e) { Fail("Kurulum ekranı açılamadı:", e); }
      finally { GC.Collect(); GC.WaitForPendingFinalizers(); Data.Clean(); }
    }
  }
}
