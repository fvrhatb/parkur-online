// Kurulum ve kaldırma ekranlarının ortak parçaları. Windows'ta hazır gelen .NET Framework ile çalışır, C# 5 ile derlenir (yap.js).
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

static class Data {
  public static Stream Open(string name) { return Assembly.GetExecutingAssembly().GetManifestResourceStream(name); }
  public static string Text(string name) { using (var r = new StreamReader(Open(name))) return r.ReadToEnd(); }
  /// Geçici klasör; kapanınca silinir.
  public static readonly string Dir = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "ParkurKur-" + Guid.NewGuid().ToString("N").Substring(0, 8));
  public static string Extract(string name, string file, Action<double> tell = null) {
    Directory.CreateDirectory(Dir); var to = System.IO.Path.Combine(Dir, file);
    using (var s = Open(name)) using (var f = File.Create(to)) {
      var buf = new byte[1 << 20]; int n; long at = 0;
      while ((n = s.Read(buf, 0, buf.Length)) > 0) { f.Write(buf, 0, n); at += n; if (tell != null) tell((double)at / s.Length); }
    }
    return to;
  }
  public static void Clean() { try { Directory.Delete(Dir, true); } catch { } }
}

/// Oyunun yazı tipi. Bilgisayara yüklenmez; harfler şekil olarak çizilir.
class Letters {
  readonly Dictionary<char, Tuple<double, Geometry>> glyphs = new Dictionary<char, Tuple<double, Geometry>>();
  /// Satır: karakter kodu, genişlik, 100 birimlik harf şekli (Baloo 2'den bir kez çıkarıldı)
  public Letters(string name) {
    foreach (var l in Data.Text(name + ".txt").Split('\n')) {
      var p = l.Split(new[] { ' ' }, 3); var g = p.Length > 2 && p[2].Trim() != "" ? Geometry.Parse("F1 " + p[2]) : Geometry.Empty; glyphs[(char)int.Parse(p[0])] = Tuple.Create(double.Parse(p[1], System.Globalization.CultureInfo.InvariantCulture), g);
    }
  }
  public Geometry Shape(string text, double size, out double width) {
    var g = new GeometryGroup { FillRule = FillRule.Nonzero }; double x = 0;
    foreach (var c in text) {
      Tuple<double, Geometry> q; if (!glyphs.TryGetValue(c, out q)) continue;
      var o = q.Item2.Clone(); o.Transform = new MatrixTransform(size / 100, 0, 0, size / 100, x, 0); g.Children.Add(o); x += q.Item1 * size;
    }
    width = x; g.Freeze(); return g;
  }
}

/// Tek satır yazı.
class Label : FrameworkElement {
  readonly Letters font; readonly double size; Geometry shape; double w; Brush fill; string text = "";
  public Pen Line; public bool Center;
  public Label(Letters f, double s, Brush b, string t = "") { font = f; size = s; fill = b; Text = t; IsHitTestVisible = false; }
  public string Text { get { return text; } set { if (value == text && shape != null) return; text = value; shape = font.Shape(value, size, out w); AutomationProperties.SetName(this, value); InvalidateMeasure(); InvalidateVisual(); } }
  public Brush Fill { set { fill = value; InvalidateVisual(); } }
  protected override Size MeasureOverride(Size a) { return new Size(w, size * 1.25); }
  protected override void OnRender(DrawingContext d) {
    d.PushTransform(new TranslateTransform(Center ? (ActualWidth - w) / 2 : 0, size * 0.92));
    if (Line != null) d.DrawGeometry(Line.Brush, Line, shape);
    d.DrawGeometry(fill, null, shape); d.Pop();
  }
}

/// Oyundaki düğme: altında kalın gölgesi vardır, basınca gömülür.
class Btn : Button {
  readonly Border face = new Border(), under = new Border(); readonly Label label;
  public Btn(Letters f, string text, double size, double w, double h, Color c, Color dark, Color ink) {
    Width = w; Height = h + 7; Cursor = Cursors.Hand; FocusVisualStyle = null;
    label = new Label(f, size, new SolidColorBrush(ink), text) { VerticalAlignment = VerticalAlignment.Center, HorizontalAlignment = HorizontalAlignment.Center };
    under.CornerRadius = face.CornerRadius = new CornerRadius(Math.Min(20, h / 2.6)); under.Background = new SolidColorBrush(dark); face.Background = new SolidColorBrush(c);
    under.Margin = new Thickness(0, 7, 0, 0); face.Margin = new Thickness(0, 0, 0, 7); face.Child = label; face.BorderThickness = new Thickness(3); face.BorderBrush = Brushes.Transparent;
    var g = new Grid(); g.Children.Add(under); g.Children.Add(face);
    Template = new ControlTemplate(typeof(Button)) { VisualTree = new FrameworkElementFactory(typeof(ContentPresenter)) }; Content = g;
    AutomationProperties.SetName(this, text);
    MouseEnter += (s, e) => face.Background = new SolidColorBrush(Color.Multiply(c, 1.08f)); MouseLeave += (s, e) => face.Background = new SolidColorBrush(c);
    GotKeyboardFocus += (s, e) => { if (InputManager.Current.MostRecentInputDevice is KeyboardDevice) face.BorderBrush = Brushes.White; }; LostKeyboardFocus += (s, e) => face.BorderBrush = Brushes.Transparent;
  }
  public string Text { set { label.Text = value; AutomationProperties.SetName(this, value); } }
  protected override void OnIsPressedChanged(DependencyPropertyChangedEventArgs e) { base.OnIsPressedChanged(e); face.Margin = IsPressed ? new Thickness(0, 5, 0, 2) : new Thickness(0, 0, 0, 7); }
}

/// Oyunun motoruyla önceden çizilmiş 3D döngüler; kareler arka planda çözülür.
class Film : Image {
  static readonly string[] all = Assembly.GetExecutingAssembly().GetManifestResourceNames(); 
  static int Count(string m) { return all.Count(n => n.StartsWith(m + "-")); }
  readonly Stopwatch clock = Stopwatch.StartNew(); readonly object gate = new object();
  readonly Dictionary<int, BitmapSource> ready = new Dictionary<int, BitmapSource>(); string mode; int shown = -1, turn; volatile bool stop;
  public Film(string first) {
    mode = first;
    Stretch = Stretch.UniformToFill; RenderOptions.SetBitmapScalingMode(this, BitmapScalingMode.Linear); Source = Decode(first, 0);
    new Thread(Work) { IsBackground = true, Priority = ThreadPriority.BelowNormal }.Start();
    CompositionTarget.Rendering += (s, e) => Tick();
  }
  double Fps { get { return mode == "kos" || mode == "son" ? 30 : 20; } }
  int At { get { return (int)(clock.Elapsed.TotalSeconds * Fps); } }
  static BitmapSource Decode(string m, int i) {
    int N = Count(m);
    var b = new BitmapImage(); b.BeginInit(); b.CacheOption = BitmapCacheOption.OnLoad; b.StreamSource = Data.Open(m + "-" + (i % N).ToString("00")); b.EndInit(); b.Freeze(); return b;
  }
  public void Play(string m) { lock (gate) { mode = m; ready.Clear(); turn++; shown = -1; clock.Restart(); } }
  public void Stop() { stop = true; }
  void Work() {
    while (!stop) {
      string m; int t, want = -1;
      lock (gate) { m = mode; t = turn; int a = At; for (int i = a; i < a + 5; i++) if (!ready.ContainsKey(i)) { want = i; break; } }
      if (want < 0) { Thread.Sleep(6); continue; }
      BitmapSource b; try { b = Decode(m, want); } catch { return; }
      lock (gate) { if (t == turn) { ready[want] = b; foreach (var k in ready.Keys.Where(k => k < want - 6).ToList()) ready.Remove(k); } }
    }
  }
  void Tick() {
    lock (gate) { int a = At; if (a == shown) return; for (int i = a; i > a - 6 && i > shown; i--) { BitmapSource b; if (ready.TryGetValue(i, out b)) { Source = b; shown = i; return; } } }
  }
}

/// Kurulum ve kaldırma pencerelerinin ortak yüzü: sahne, logo, kapatma düğmeleri, çubuk.
class Sahne : Window {
  protected static Color C(string s) { return (Color)ColorConverter.ConvertFromString(s); }
  protected static Brush B(string s) { return new SolidColorBrush(C(s)); }
  protected static readonly Color Ink = C("#2b1b4d"), Sun = C("#ffd93d"), Pink = C("#ff5d8f");
  protected const double W = 880, H = 550;
  protected readonly Canvas root = new Canvas { Width = W, Height = H, ClipToBounds = true }; protected readonly Film film; protected readonly Letters big = new Letters("kalin"), mid = new Letters("orta");
  protected readonly Canvas rail = new Canvas { Visibility = Visibility.Hidden }; protected Rectangle bar, flash; protected Label state, pct, tip; protected string step = "ilk"; protected readonly Stopwatch clock = Stopwatch.StartNew(); protected double shown;

  protected T Put<T>(Canvas to, T e, double x, double y) where T : UIElement { Canvas.SetLeft(e, x); Canvas.SetTop(e, y); to.Children.Add(e); return e; }
  protected Sahne(string title, string first, double shade) {
    film = new Film(first); Title = title; Width = W; Height = H; WindowStyle = WindowStyle.None; ResizeMode = ResizeMode.CanMinimize; WindowStartupLocation = WindowStartupLocation.CenterScreen; Background = B("#4db5f7");
    Content = root; film.Width = W; film.Height = H; Put(root, film, 0, 0);
    // Yazılar okunsun diye alt taraf hafif koyulaşır
    Put(root, new Rectangle { Width = W, Height = shade, IsHitTestVisible = false, Fill = new LinearGradientBrush(Color.FromArgb(0, 43, 27, 77), Color.FromArgb(205, 43, 27, 77), 90) }, 0, H - shade);
    var logo = new Canvas { RenderTransform = new RotateTransform(-4) };
    var pen = new Pen(new SolidColorBrush(Ink), 25) { LineJoin = PenLineJoin.Round };
    Put(logo, new Label(big, 92, Brushes.White, "Parkur") { Line = pen }, 0, 0); Put(logo, new Label(big, 92, Brushes.White, "Online") { Line = pen }, 14, 74); Put(root, logo, 34, 38);
    root.MouseLeftButtonDown += (s, e) => { if (e.ButtonState == MouseButtonState.Pressed) try { DragMove(); } catch { } };
    SourceInitialized += (s, e) => Round(); KeyDown += (s, e) => { if (e.Key == Key.Escape) Close(); }; Closed += (s, e) => film.Stop();
  }
  /// Durum yazısı, yüzde, çubuk ve ipucu; en üstte beyaz parlama ile köşe düğmeleri. En son çağrılır.
  protected void Front() {
    state = Put(root, new Label(big, 34, Brushes.White) { Visibility = Visibility.Hidden }, 38, H - 132);
    pct = Put(root, new Label(big, 34, new SolidColorBrush(Sun)) { Visibility = Visibility.Hidden }, W - 130, H - 132);
    var edge = new Border { Width = W - 76, Height = 32, CornerRadius = new CornerRadius(16), Background = Brushes.White, BorderBrush = new SolidColorBrush(Ink), BorderThickness = new Thickness(4) }; Put(rail, edge, 0, 0);
    var stripe = new DrawingBrush(new DrawingGroup { Children = { new GeometryDrawing(new SolidColorBrush(Sun), null, new RectangleGeometry(new Rect(0, 0, 32, 24))), new GeometryDrawing(B("#ffb52e"), null, Geometry.Parse("M0,24 L12,0 L28,0 L16,24 Z")) } }) { TileMode = TileMode.Tile, Viewport = new Rect(0, 0, 32, 24), ViewportUnits = BrushMappingMode.Absolute, Viewbox = new Rect(0, 0, 32, 24), ViewboxUnits = BrushMappingMode.Absolute };
    var slide = new TranslateTransform(); stripe.Transform = slide; slide.BeginAnimation(TranslateTransform.XProperty, new DoubleAnimation(0, 32, TimeSpan.FromSeconds(0.8)) { RepeatBehavior = RepeatBehavior.Forever });
    bar = new Rectangle { Height = 24, Width = 24, RadiusX = 12, RadiusY = 12, Fill = stripe }; Put(rail, bar, 4, 4); Put(root, rail, 38, H - 84);
    tip = Put(root, new Label(mid, 17, Brushes.White) { Visibility = Visibility.Hidden }, 40, H - 42);
    flash = Put(root, new Rectangle { Width = W, Height = H, Fill = Brushes.White, Opacity = 0, IsHitTestVisible = false }, 0, 0);
    Small("M3,3 L13,13 M13,3 L3,13", "Kapat", W - 50, () => Close()); Small("M3,8 L13,8", "Simge durumuna küçült", W - 90, () => WindowState = WindowState.Minimized);
  }
  /// Çubuk gerçek ilerlemeye yumuşak yaklaşır, geri gitmez.
  protected void Fill(double to, bool done) { shown += (to - shown) * 0.09; if (done && shown > 0.996) shown = 1; bar.Width = Math.Max(24, (W - 84) * shown); pct.Text = "%" + Math.Floor(shown * 100); }
  protected ToggleButton Check(string text, bool on) {
    var box = new Border { Width = 26, Height = 26, CornerRadius = new CornerRadius(8), Background = Brushes.White, BorderBrush = new SolidColorBrush(Ink), BorderThickness = new Thickness(3) };
    var tick = new Path { Data = Geometry.Parse("M4,10 L8.5,14.5 L16,5"), Stroke = new SolidColorBrush(Ink), StrokeThickness = 3.6, StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round, StrokeLineJoin = PenLineJoin.Round, Visibility = on ? Visibility.Visible : Visibility.Hidden }; box.Child = tick;
    var line = new StackPanel { Orientation = Orientation.Horizontal, Background = Brushes.Transparent }; line.Children.Add(box); line.Children.Add(new Label(mid, 18, Brushes.White, text) { Margin = new Thickness(10, 1, 0, 0) });
    var c = new ToggleButton { IsChecked = on, Cursor = Cursors.Hand, Content = line, Template = new ControlTemplate(typeof(ToggleButton)) { VisualTree = new FrameworkElementFactory(typeof(ContentPresenter)) } }; AutomationProperties.SetName(c, text);
    c.Checked += (s, e) => tick.Visibility = Visibility.Visible; c.Unchecked += (s, e) => tick.Visibility = Visibility.Hidden; return c;
  }
  protected void Small(string path, string name, double x, Action fn) {
    var b = new Button { Cursor = Cursors.Hand, Template = new ControlTemplate(typeof(Button)) { VisualTree = new FrameworkElementFactory(typeof(ContentPresenter)) } };
    var f = new Border { Width = 34, Height = 34, CornerRadius = new CornerRadius(17), Background = new SolidColorBrush(Color.FromArgb(225, 255, 255, 255)), Child = new Path { Data = Geometry.Parse(path), Stroke = new SolidColorBrush(Ink), StrokeThickness = 3, StrokeStartLineCap = PenLineCap.Round, StrokeEndLineCap = PenLineCap.Round, Margin = new Thickness(9) } };
    b.Content = f; b.Click += (s, e) => fn(); b.MouseEnter += (s, e) => f.Background = new SolidColorBrush(Sun); b.MouseLeave += (s, e) => f.Background = new SolidColorBrush(Color.FromArgb(225, 255, 255, 255)); AutomationProperties.SetName(b, name); Put(root, b, x, 16);
  }
  protected void Flash() { flash.BeginAnimation(OpacityProperty, new DoubleAnimation(0.9, 0, TimeSpan.FromMilliseconds(420))); }
  [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int s);
  /// Windows 11'de köşeler yuvarlanır; eskisinde düz kalır.
  void Round() { try { int v = 2; DwmSetWindowAttribute(new WindowInteropHelper(this).Handle, 33, ref v, 4); } catch { } }
  /// Deneme: PARKUR_KUR_RESIM klasör adıysa ekranın kendi resmini kaydeder. each: kaçıncı resim, sonraki adım.
  protected void Shot(Action<int> each, Func<string> log) {
#if DENEME
    var dir = Environment.GetEnvironmentVariable("PARKUR_KUR_RESIM"); if (string.IsNullOrEmpty(dir)) return;
    int n = 0; var t = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromMilliseconds(700) };
    t.Tick += (s, e) => {
      n++; var r = new RenderTargetBitmap((int)(W * 1.5), (int)(H * 1.5), 144, 144, PixelFormats.Pbgra32); r.Render(root); var p = new JpegBitmapEncoder { QualityLevel = 88 }; p.Frames.Add(BitmapFrame.Create(r));
      using (var f = File.Create(System.IO.Path.Combine(dir, n.ToString("00") + "-" + step + ".jpg"))) p.Save(f);
      File.AppendAllText(System.IO.Path.Combine(dir, "gunluk.txt"), clock.ElapsedMilliseconds + " " + step + " " + log() + "\r\n"); each(n);
    }; t.Start(); Closed += (s, e) => t.Stop();
#endif
  }
  public static void Open(string what) { try { Process.Start(new ProcessStartInfo(what) { UseShellExecute = true, WorkingDirectory = File.Exists(what) ? System.IO.Path.GetDirectoryName(what) : "" }); } catch { } }
  public static void Fail(string title, Exception e) {
#if DENEME
    File.WriteAllText(System.IO.Path.Combine(Environment.GetEnvironmentVariable("PARKUR_KUR_RESIM") ?? System.IO.Path.GetTempPath(), "hata.txt"), e.ToString());
#else
    MessageBox.Show(title + "\n" + e.Message, "Parkur Online");
#endif
  }
}
