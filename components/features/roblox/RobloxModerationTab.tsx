"use client"

import React, { useState } from 'react';
import {
  Ban,
  CloudLightning,
  CloudRain,
  Gamepad2,
  Loader2,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Send,
  Snowflake,
  Sun,
  UserX,
  Wind,
} from 'lucide-react';

import { Button } from '@/components/ui/button';

type RobloxAction = 'global_message' | 'kick' | 'ban' | 'unban' | 'global_weather';

/** Ban entry as returned by the Roblox Open Cloud user-restrictions API. */
interface RobloxBan {
  user?: string;
  gameJoinRestriction?: {
    displayReason?: string;
    privateReason?: string;
    excludeAltAccounts?: boolean;
  };
}

const BAN_DURATIONS = [
  { value: '-1s', label: 'Permanent' },
  { value: '3600s', label: '1 hour' },
  { value: '43200s', label: '12 hours' },
  { value: '86400s', label: '1 day' },
  { value: '604800s', label: '1 week' },
  { value: '2592000s', label: '30 days' },
];

const BROADCAST_TEMPLATES = [
  'Maintenance starting soon! Please save your progress.',
  'A new update has been released! Rejoin to get the latest features.',
  'Admin alert: Please follow the community rules.',
  'Special event active! Double XP is now enabled.',
];

const WEATHER_OPTIONS = [
  { id: 'Clear', label: 'Clear', icon: Sun },
  { id: 'Rain', label: 'Rain', icon: CloudRain },
  { id: 'Wind', label: 'Wind', icon: Wind },
  { id: 'Storm', label: 'Storm', icon: CloudLightning },
  { id: 'Blizzard', label: 'Blizzard', icon: Snowflake },
];

const inputClasses =
  'w-full h-9 bg-background border border-border rounded-md text-xs text-foreground px-3 placeholder:text-muted-foreground/50 focus:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:border-ring disabled:opacity-50';

const labelClasses =
  'text-[10px] font-medium uppercase tracking-wide text-muted-foreground block';

interface RobloxModerationTabProps {
  robloxTargetUser: string;
  setRobloxTargetUser: (value: string) => void;
  robloxModerationReason: string;
  setRobloxModerationReason: (value: string) => void;
  robloxBanDuration: string;
  setRobloxBanDuration: (value: string) => void;
  robloxBroadcastMessage: string;
  setRobloxBroadcastMessage: (value: string) => void;
  robloxGlobalWeather: string;
  setRobloxGlobalWeather: (value: string) => void;
  robloxActiveBans: RobloxBan[];
  isLoadingRobloxBans: boolean;
  isSubmittingRoblox: boolean;
  fetchActiveBans: () => void | Promise<void>;
  handleRobloxAction: (action: RobloxAction, customTarget?: string) => void | Promise<unknown>;
}

export function RobloxModerationTab({
  robloxTargetUser,
  setRobloxTargetUser,
  robloxModerationReason,
  setRobloxModerationReason,
  robloxBanDuration,
  setRobloxBanDuration,
  robloxBroadcastMessage,
  setRobloxBroadcastMessage,
  robloxGlobalWeather,
  setRobloxGlobalWeather,
  robloxActiveBans,
  isLoadingRobloxBans,
  isSubmittingRoblox,
  fetchActiveBans,
  handleRobloxAction,
}: RobloxModerationTabProps) {
  // Presentation-only tracking of which action is in flight, so only the
  // active button shows a spinner while every action button is disabled.
  const [pendingAction, setPendingAction] = useState<RobloxAction | null>(null);
  const [pendingUnbanId, setPendingUnbanId] = useState<string | null>(null);

  const runAction = async (action: RobloxAction, customTarget?: string) => {
    setPendingAction(action);
    if (action === 'unban') setPendingUnbanId(customTarget ?? null);
    try {
      await handleRobloxAction(action, customTarget);
    } finally {
      setPendingAction(null);
      setPendingUnbanId(null);
    }
  };

  const confirmPlayerAction = (action: 'kick' | 'ban') => {
    const target = robloxTargetUser.trim();
    // If existing toast validation will reject the request anyway
    // (no target, or ban without reason), skip the confirm dialog and
    // let the handler surface its warning toast.
    const passesValidation = target && (action === 'kick' || robloxModerationReason.trim());
    if (passesValidation) {
      const durationLabel =
        BAN_DURATIONS.find(d => d.value === robloxBanDuration)?.label ?? robloxBanDuration;
      const message =
        action === 'ban'
          ? `Ban "${target}" (duration: ${durationLabel})? The player will lose access to the game.`
          : `Kick "${target}" from all active servers?`;
      if (!window.confirm(message)) return;
    }
    runAction(action);
  };

  const isPending = (action: RobloxAction) => isSubmittingRoblox && pendingAction === action;

  return (
    <div className="max-w-[1200px] mx-auto space-y-4">
      {/* Console header */}
      <div className="flex items-center justify-between gap-3 bg-card border border-border/60 rounded-lg px-4 h-12">
        <div className="flex items-center gap-2 min-w-0">
          <Gamepad2 className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-medium text-foreground truncate">Zero Downuniverse moderation console</h2>
        </div>
        <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500" aria-hidden="true" />
          Open Cloud synced
        </span>
      </div>

      {/* Section A: Player actions */}
      <section aria-labelledby="roblox-player-actions" className="bg-card border border-border/60 rounded-lg overflow-hidden">
        <header className="h-12 flex items-center gap-2 px-4 border-b border-border/60">
          <UserX className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
          <h3 id="roblox-player-actions" className="text-sm font-medium text-foreground">Player actions</h3>
          <span className="ml-auto text-[10px] uppercase tracking-wide text-muted-foreground hidden sm:block">
            Kick, ban or unban a player
          </span>
        </header>

        <div className="p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="roblox-target" className={labelClasses}>Username / User ID</label>
              <input
                id="roblox-target"
                value={robloxTargetUser}
                onChange={(e) => setRobloxTargetUser(e.target.value)}
                placeholder="e.g. builderman or 156"
                disabled={isSubmittingRoblox}
                className={inputClasses}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="roblox-ban-duration" className={labelClasses}>Ban duration</label>
              <select
                id="roblox-ban-duration"
                value={robloxBanDuration}
                onChange={(e) => setRobloxBanDuration(e.target.value)}
                disabled={isSubmittingRoblox}
                className={inputClasses}
              >
                {BAN_DURATIONS.map(d => (
                  <option key={d.value} value={d.value}>{d.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="roblox-reason" className={labelClasses}>Reason</label>
            <input
              id="roblox-reason"
              value={robloxModerationReason}
              onChange={(e) => setRobloxModerationReason(e.target.value)}
              placeholder="Shown to the player. Required for bans."
              disabled={isSubmittingRoblox}
              className={inputClasses}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border/60">
            <p className="text-xs text-muted-foreground">
              Duration only applies to bans. Kicks remove the player from active servers.
            </p>
            <div className="flex gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => confirmPlayerAction('kick')}
                disabled={isSubmittingRoblox || !robloxTargetUser.trim()}
              >
                {isPending('kick') ? <Loader2 className="animate-spin" aria-hidden="true" /> : <UserX aria-hidden="true" />}
                Kick player
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => confirmPlayerAction('ban')}
                disabled={isSubmittingRoblox || !robloxTargetUser.trim()}
              >
                {isPending('ban') ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Ban aria-hidden="true" />}
                Ban player
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Section B: Global actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Broadcast */}
        <section aria-labelledby="roblox-broadcast" className="bg-card border border-border/60 rounded-lg overflow-hidden flex flex-col">
          <header className="h-12 flex items-center gap-2 px-4 border-b border-border/60">
            <Megaphone className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <h3 id="roblox-broadcast" className="text-sm font-medium text-foreground">Server broadcast</h3>
            <span className="ml-auto text-[10px] uppercase tracking-wide text-muted-foreground hidden sm:block">
              All active servers
            </span>
          </header>

          <div className="p-4 space-y-4 flex-1 flex flex-col">
            <div className="space-y-1.5">
              <label htmlFor="roblox-broadcast-message" className={labelClasses}>Message</label>
              <input
                id="roblox-broadcast-message"
                value={robloxBroadcastMessage}
                onChange={(e) => setRobloxBroadcastMessage(e.target.value)}
                placeholder="Message shown to every player in-game"
                disabled={isSubmittingRoblox}
                className={inputClasses}
              />
            </div>

            <div className="space-y-1.5 flex-1">
              <span className={labelClasses}>Templates</span>
              <div className="flex flex-col gap-1">
                {BROADCAST_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => setRobloxBroadcastMessage(tpl)}
                    disabled={isSubmittingRoblox}
                    className="text-left text-xs text-muted-foreground hover:text-foreground hover:bg-accent rounded-md px-2 py-1.5 truncate transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
                    title={tpl}
                  >
                    {tpl}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-border/60 flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => runAction('global_message')}
                disabled={isSubmittingRoblox || !robloxBroadcastMessage.trim()}
              >
                {isPending('global_message') ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
                Send broadcast
              </Button>
            </div>
          </div>
        </section>

        {/* Weather */}
        <section aria-labelledby="roblox-weather" className="bg-card border border-border/60 rounded-lg overflow-hidden flex flex-col">
          <header className="h-12 flex items-center gap-2 px-4 border-b border-border/60">
            <CloudRain className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <h3 id="roblox-weather" className="text-sm font-medium text-foreground">Global weather</h3>
            <span className="ml-auto text-[10px] uppercase tracking-wide text-muted-foreground hidden sm:block">
              Whole universe
            </span>
          </header>

          <div className="p-4 space-y-4 flex-1 flex flex-col">
            <div className="space-y-1.5 flex-1">
              <span id="roblox-weather-label" className={labelClasses}>Condition</span>
              <div role="radiogroup" aria-labelledby="roblox-weather-label" className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {WEATHER_OPTIONS.map((w) => {
                  const Icon = w.icon;
                  const active = robloxGlobalWeather === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setRobloxGlobalWeather(w.id)}
                      disabled={isSubmittingRoblox}
                      className={`flex items-center gap-2 h-9 px-3 rounded-md border text-xs font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50 ${
                        active
                          ? 'bg-accent text-foreground border-border'
                          : 'bg-background text-muted-foreground border-border/60 hover:bg-accent/50 hover:text-foreground'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {w.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-border/60 flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => runAction('global_weather')}
                disabled={isSubmittingRoblox || !robloxGlobalWeather}
              >
                {isPending('global_weather') && <Loader2 className="animate-spin" aria-hidden="true" />}
                Apply weather
              </Button>
            </div>
          </div>
        </section>
      </div>

      {/* Section C: Active bans */}
      <section aria-labelledby="roblox-active-bans" className="bg-card border border-border/60 rounded-lg overflow-hidden">
        <header className="h-12 flex items-center gap-2 px-4 border-b border-border/60">
          <ShieldCheck className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
          <h3 id="roblox-active-bans" className="text-sm font-medium text-foreground">Active bans</h3>
          {!isLoadingRobloxBans && (
            <span className="text-[10px] text-muted-foreground font-medium tabular-nums">
              {robloxActiveBans.length}
            </span>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="ml-auto text-muted-foreground hover:text-foreground"
            onClick={() => fetchActiveBans()}
            disabled={isLoadingRobloxBans}
            aria-label="Refresh active bans"
          >
            <RefreshCw className={isLoadingRobloxBans ? 'animate-spin' : undefined} aria-hidden="true" />
          </Button>
        </header>

        {isLoadingRobloxBans ? (
          <div className="divide-y divide-border/40" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-4 px-4 py-3 animate-pulse">
                <div className="h-3 w-20 rounded bg-accent" />
                <div className="h-3 flex-1 max-w-[240px] rounded bg-accent" />
                <div className="h-3 w-16 rounded bg-accent ml-auto" />
              </div>
            ))}
          </div>
        ) : robloxActiveBans.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center px-4 py-12 select-none">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-border/60 bg-card">
              <ShieldCheck className="w-5 h-5 stroke-[1.2] text-muted-foreground" aria-hidden="true" />
            </div>
            <h4 className="text-sm font-semibold text-foreground">No active bans</h4>
            <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-muted-foreground">
              Player restrictions applied from this console or Creator Hub will show up here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-border/60">
                  <th scope="col" className="px-4 py-2.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">User ID</th>
                  <th scope="col" className="px-4 py-2.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Display reason</th>
                  <th scope="col" className="px-4 py-2.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground hidden md:table-cell">Private note</th>
                  <th scope="col" className="px-4 py-2.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground hidden sm:table-cell">Alt prevention</th>
                  <th scope="col" className="px-4 py-2.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {robloxActiveBans.map((ban, idx) => {
                  const userPath = ban.user || '';
                  const userId = userPath.split('/').pop() || 'Unknown';
                  const restriction = ban.gameJoinRestriction || {};
                  const unbanning = isSubmittingRoblox && pendingAction === 'unban' && pendingUnbanId === userId;

                  return (
                    <tr key={userId || idx} className="hover:bg-accent/30 transition-colors">
                      <td className="px-4 py-2.5 font-mono font-medium text-foreground whitespace-nowrap">{userId}</td>
                      <td className="px-4 py-2.5 text-muted-foreground max-w-[220px] truncate" title={restriction.displayReason || undefined}>
                        {restriction.displayReason || <span className="italic text-muted-foreground/50">None</span>}
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground max-w-[220px] truncate hidden md:table-cell" title={restriction.privateReason || undefined}>
                        {restriction.privateReason || <span className="italic text-muted-foreground/50">None</span>}
                      </td>
                      <td className="px-4 py-2.5 hidden sm:table-cell">
                        <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                          {!restriction.excludeAltAccounts ? 'On' : 'Off'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => runAction('unban', userId)}
                          disabled={isSubmittingRoblox}
                          aria-label={`Unban user ${userId}`}
                        >
                          {unbanning && <Loader2 className="animate-spin" aria-hidden="true" />}
                          Unban
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
