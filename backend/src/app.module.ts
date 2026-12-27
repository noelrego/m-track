import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminModule } from './admin/admin.module';
import { AiAssistModule } from './aiassist/aiassist.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { LoggerModule } from './common';
import { ExpenseModule } from './expense/expense.module';
import { EmiModule } from './emi/emi.module';
import { HouseModule } from './house/house.module';
import { ReportModule } from './report/report.module';
import { TagsModule } from './tags/tags.module';
import { SpendingJournalsModule } from './spending-journals/spending-journals.module';

@Module({
  imports: [
    LoggerModule,
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('MONGO_URI', 'mongodb://mongo:27017/m_track'),
      }),
    }),
    AuthModule,
    AdminModule,
    AiAssistModule,
    CategoriesModule,
    TagsModule,
    ExpenseModule,
    EmiModule,
    ReportModule,
    HouseModule,
    SpendingJournalsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
