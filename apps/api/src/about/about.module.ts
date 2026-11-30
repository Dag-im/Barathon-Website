import { Module } from '@nestjs/common';
import {
  AboutPublicController,
  CoreValuesAdminController,
  CoreValuesService,
  LeaderMessagesAdminController,
  LeaderMessagesService,
  TimelineAdminController,
  TimelineService,
} from './about';

/** About page content: leader messages, timeline entries and mission and value items (backend-plan 3.9, 6.3.5). */
@Module({
  controllers: [LeaderMessagesAdminController, CoreValuesAdminController, TimelineAdminController, AboutPublicController],
  providers: [LeaderMessagesService, CoreValuesService, TimelineService],
  exports: [LeaderMessagesService, CoreValuesService, TimelineService],
})
export class AboutModule {}
