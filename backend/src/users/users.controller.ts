import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard, CurrentUser } from '../auth/auth.guard.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { UsersService } from './users.service.js';

const updateSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  birthdate: z.iso.date().optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  bio: z.string().max(500).optional(),
  job: z.string().max(100).optional(),
  city: z.string().max(100).optional(),
  intent: z.enum(['serious', 'casual', 'friends', 'unsure']).optional(),
  interests: z.array(z.string()).max(10).optional(),
  photos: z.array(z.url()).max(6).optional(),
});

const preferencesSchema = z.object({
  ageMin: z.number().int().min(18).max(99),
  ageMax: z.number().int().min(18).max(99),
  maxDistanceKm: z.number().int().min(1).max(200),
  showGender: z.array(z.enum(['male', 'female', 'other'])).optional(),
});

const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const reportSchema = z.object({ reason: z.string().min(1).max(500) });

@Controller()
@UseGuards(AuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('users/me')
  me(@CurrentUser() userId: string) {
    return this.users.getMe(userId);
  }

  @Patch('users/me')
  update(@CurrentUser() userId: string, @Body(new ZodPipe(updateSchema)) body: z.infer<typeof updateSchema>) {
    return this.users.updateMe(userId, body);
  }

  @Put('users/me/preferences')
  preferences(
    @CurrentUser() userId: string,
    @Body(new ZodPipe(preferencesSchema)) body: z.infer<typeof preferencesSchema>,
  ) {
    return this.users.updatePreferences(userId, body);
  }

  @Put('users/me/location')
  location(@CurrentUser() userId: string, @Body(new ZodPipe(locationSchema)) body: z.infer<typeof locationSchema>) {
    return this.users.updateLocation(userId, body.lat, body.lng);
  }

  @Get('users/:id')
  profile(@CurrentUser() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.getPublicProfile(userId, id);
  }

  @Post('users/:id/block')
  block(@CurrentUser() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.block(userId, id);
  }

  @Post('users/:id/report')
  report(
    @CurrentUser() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(reportSchema)) body: z.infer<typeof reportSchema>,
  ) {
    return this.users.report(userId, id, body.reason);
  }

  @Get('discover')
  async discover(@CurrentUser() userId: string, @Query('limit') limit?: string) {
    await this.users.touch(userId);
    return this.users.discover(userId, Math.min(Number(limit) || 20, 50));
  }
}
