import { ChangeDetectorRef, OnDestroy, Pipe, PipeTransform } from '@angular/core';
import { LocalizationService, MessageKey, MessageParams } from './localization.service';

@Pipe({ name: 'translate', standalone: true, pure: false })
export class TranslatePipe implements PipeTransform, OnDestroy {
  private readonly subscription = this.i18n.locale$.subscribe(() => this.cdr.markForCheck());

  constructor(private readonly i18n: LocalizationService, private readonly cdr: ChangeDetectorRef) {}

  transform(key: MessageKey, params?: MessageParams): string {
    return this.i18n.message(key, params);
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }
}
