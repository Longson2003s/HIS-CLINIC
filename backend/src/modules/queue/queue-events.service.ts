import { Injectable } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';

@Injectable()
export class QueueEventsService {
  private readonly subject = new Subject<void>();

  readonly changes$: Observable<void> = this.subject.asObservable().pipe(debounceTime(100));

  notifyChange(): void {
    this.subject.next();
  }
}
