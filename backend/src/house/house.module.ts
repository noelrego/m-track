import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HouseController } from './house.controller';
import { HouseService } from './house.service';
import { billSchema, projectSchema, receiptSchema } from './house.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'HouseProject', schema: projectSchema },
      { name: 'HouseBill', schema: billSchema },
      { name: 'HouseReceipt', schema: receiptSchema },
    ]),
  ],
  controllers: [HouseController],
  providers: [HouseService],
})
export class HouseModule {}
