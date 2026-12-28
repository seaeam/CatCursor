#pragma once
#include "graphics.h"
#include "preferences.h"
namespace draw {
inline void marker(Graphics &g, int style, int rgb, float x, float y, float side, bool outline = true) {
    auto state = g.Save();
    g.TranslateTransform(x, y);
    g.ScaleTransform(side / 50, side / 50);
    SolidBrush white(ink(0xffffff)), color(ink(rgb));
    if (style == Paw) {
        GraphicsPath path(FillModeWinding);
        for (float sign : {-1.f, 1.f})
            for (bool outer : {false, true}) {
                GraphicsPath toe;
                toe.AddEllipse(-5.3f, -7.3f, 10.6f, 14.6f);
                Matrix m;
                m.Translate(sign * (outer ? 17.6f : 6.6f), outer ? -4.f : -12.4f);
                m.Rotate(sign * (outer ? .48f : .13f) * degrees);
                toe.Transform(&m);
                path.AddPath(&toe, FALSE);
            }
        path.StartFigure();
        path.AddBezier(-10, 8, -12, -6, 12, -6, 10, 8);
        path.AddBezier(10, 8, 20, 13, 13, 24, 5, 18);
        path.AddBezier(5, 18, 3, 22, -3, 22, -5, 18);
        path.AddBezier(-5, 18, -13, 24, -20, 13, -10, 8);
        path.CloseFigure();
        if (outline) {
            Pen pen(ink(0xffffff), 4);
            pen.SetLineJoin(LineJoinRound);
            g.DrawPath(&pen, &path);
        }
        g.FillPath(&color, &path);
        g.FillEllipse(&white, -2.9f, 5.1f, 5.8f, 5.8f);
    } else if (style == Arrow) {
        Point points[] = {{-11, -18}, {10, 4}, {1, 4}, {5, 15}, {0, 17}, {-4, 6}, {-11, 13}};
        Pen border(ink(0x282828), 2.4f);
        border.SetLineJoin(LineJoinRound);
        g.FillPolygon(&white, points, 7);
        g.DrawPolygon(&border, points, 7);
    } else {
        if (outline)
            g.FillEllipse(&white, -25, -25, 50, 50);
        float radius = outline ? 25 - (side == 16 ? 3 : 2.7f) * 50 / side : 25;
        g.FillEllipse(&color, -radius, -radius, 2 * radius, 2 * radius);
    }
    g.Restore(state);
}
} // namespace draw
