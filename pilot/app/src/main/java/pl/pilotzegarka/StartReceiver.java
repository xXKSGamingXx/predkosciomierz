package pl.pilotzegarka;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Po restarcie telefonu i po aktualizacji wraca do stanu z przełącznika. */
public final class StartReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (PilotService.wanted(context)) PilotService.set(context, true);
    }
}
