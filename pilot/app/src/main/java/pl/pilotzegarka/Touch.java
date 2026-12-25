package pl.pilotzegarka;

import android.content.Context;

/**
 * Dotyk z zegarka. Jest tylko w wariancie „dotyk”, bo wymaga usługi dostępności,
 * a apki z nią Play Protect blokuje przy instalacji spoza sklepu.
 */
abstract class Touch {
    static volatile Touch me;

    abstract Context context();

    abstract void gesture(float[] a, float[] b, long ms);

    abstract boolean back();
}
