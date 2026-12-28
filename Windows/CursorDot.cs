using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;

internal static class CursorDot
{
    [StructLayout(LayoutKind.Sequential)]
    struct IconInfo
    {
        public int icon, x, y;
        public IntPtr mask, color;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct CursorInfo
    {
        public int size, flags;
        public IntPtr cursor;
        public Point position;
    }

    [DllImport("user32")] static extern bool GetCursorInfo(ref CursorInfo info);
    [DllImport("user32", EntryPoint = "LoadCursorW")] static extern IntPtr LoadCursor(IntPtr instance, IntPtr id);

    public static bool IsBusy()
    {
        var info = new CursorInfo { size = Marshal.SizeOf<CursorInfo>() };
        return GetCursorInfo(ref info) && (info.flags & 1) != 0 && info.cursor != IntPtr.Zero &&
            (info.cursor == LoadCursor(IntPtr.Zero, new IntPtr(32514)) || // IDC_WAIT
             info.cursor == LoadCursor(IntPtr.Zero, new IntPtr(32650)));  // IDC_APPSTARTING
    }

    [DllImport("user32")] static extern bool GetIconInfo(IntPtr icon, out IconInfo info);
    [DllImport("user32")] static extern IntPtr CreateIconIndirect(ref IconInfo info);
    [DllImport("user32")] static extern bool DestroyIcon(IntPtr icon);
    [DllImport("user32")] static extern bool SetSystemCursor(IntPtr cursor, int id);
    [DllImport("user32")] static extern int GetSystemMetrics(int index);
    [DllImport("gdi32")] static extern bool DeleteObject(IntPtr obj);
    [DllImport("user32")] static extern bool SystemParametersInfo(int action, int param, IntPtr value, int flags);

    // SPI_SETCURSORS reloads the user's scheme without writing to the registry.
    public static bool Restore() => SystemParametersInfo(0x57, 0, IntPtr.Zero, 0);

    public static void Apply(bool hidden)
    {
        int size = Math.Max(32, GetSystemMetrics(13));
        using var bitmap = new Bitmap(size, size);
        if (!hidden)
        {
            using var g = Graphics.FromImage(bitmap);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.PixelOffsetMode = PixelOffsetMode.Half;
            g.TranslateTransform(size / 2, size / 2);
            g.ScaleTransform(size / 32f, size / 32f);
            using var ink = new SolidBrush(Color.FromArgb(5, 5, 5));
            g.FillEllipse(Brushes.White, -8, -8, 16, 16);
            g.FillEllipse(ink, -5, -5, 10, 10);
        }
        var icon = bitmap.GetHicon();
        try
        {
            if (!GetIconInfo(icon, out var info)) throw new Exception("无法读取指针图像");
            try
            {
                info.icon = 0;
                info.x = info.y = size / 2;
                // SetSystemCursor consumes each handle. Applications can still use custom cursors.
                foreach (int id in new[] {32512,32513,32514,32515,32516,32642,32643,32644,32645,32646,32648,32649,32650,32651})
                {
                    var cursor = CreateIconIndirect(ref info);
                    if (cursor == IntPtr.Zero || !SetSystemCursor(cursor, id))
                        throw new Exception("无法设置 Windows 指针");
                }
            }
            finally { DeleteObject(info.mask); DeleteObject(info.color); }
        }
        finally { DestroyIcon(icon); }
    }
}
