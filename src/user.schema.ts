import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true })
export class User {
  @Prop({ type: Number, required: true, unique: true, index: true })
  telegramId: number;

  @Prop({ type: String })
  fullName?: string;

  @Prop({ type: Number })
  phone: string;
}

export const UserSchema = SchemaFactory.createForClass(User);
