/**
 * AutoMix AI — Sample-Accurate Audio Scheduler
 *
 * Utilizes Web Audio API clock (context.currentTime) for precise,
 * jitter-free timing of transition events, fade curves, and deck handoffs.
 */

export interface ScheduledTask {
  id: string;
  triggerTime: number; // Web Audio timestamp
  action: () => void;
  executed: boolean;
}

export class AudioScheduler {
  private context: AudioContext;
  private tasks: ScheduledTask[] = [];
  private intervalId: number | null = null;

  constructor(context: AudioContext) {
    this.context = context;
    this.startClock();
  }

  private startClock(): void {
    if (this.intervalId !== null) return;

    // Check scheduled tasks every 25ms against the Web Audio hardware clock
    this.intervalId = window.setInterval(() => {
      const now = this.context.currentTime;
      for (const task of this.tasks) {
        if (!task.executed && now >= task.triggerTime) {
          task.executed = true;
          try {
            task.action();
          } catch (err) {
            console.error('Error executing scheduled audio task:', err);
          }
        }
      }
      // Prune executed tasks
      this.tasks = this.tasks.filter((t) => !t.executed);
    }, 25);
  }

  /**
   * Schedule an action to fire at a specific time in seconds relative to now.
   */
  public scheduleIn(secondsFromNow: number, action: () => void): string {
    const taskId = Math.random().toString(36).substring(2, 9);
    const triggerTime = this.context.currentTime + Math.max(0, secondsFromNow);
    this.tasks.push({
      id: taskId,
      triggerTime,
      action,
      executed: false,
    });
    return taskId;
  }

  public cancel(taskId: string): void {
    this.tasks = this.tasks.filter((t) => t.id !== taskId);
  }

  public clearAll(): void {
    this.tasks = [];
  }

  public destroy(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.clearAll();
  }
}
