import { Controller, Get, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiQuery, ApiTags } from '@nestjs/swagger';

@ApiTags('Maps & Location')
@Controller('maps')
export class MapsController {
  constructor(private readonly configService: ConfigService) {}

  @Get('location')
  @ApiQuery({ name: 'customerLat', required: false, type: Number })
  @ApiQuery({ name: 'customerLng', required: false, type: Number })
  getRestaurantAndCustomerLocation(
    @Query('customerLat') customerLat?: string,
    @Query('customerLng') customerLng?: string,
  ) {
    const name = this.configService.get<string>(
      'RESTAURANT_NAME',
      'ServeStack Fast Food',
    );
    const address = this.configService.get<string>(
      'RESTAURANT_ADDRESS',
      '123 Food Street, Satellite Town, Rawalpindi, Punjab, Pakistan',
    );
    const lat = Number(this.configService.get<string>('RESTAURANT_LAT', '33.6362'));
    const lng = Number(this.configService.get<string>('RESTAURANT_LNG', '73.0714'));
    const apiKey = this.configService.get<string>('GOOGLE_MAPS_API_KEY', '').trim();

    const cLat = customerLat ? Number(customerLat) : null;
    const cLng = customerLng ? Number(customerLng) : null;

    const directionsUrl =
      cLat !== null && cLng !== null && !Number.isNaN(cLat) && !Number.isNaN(cLng)
        ? `https://www.google.com/maps/dir/?api=1&origin=${cLat},${cLng}&destination=${lat},${lng}`
        : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

    const embedUrl = apiKey
      ? `https://www.google.com/maps/embed/v1/place?key=${apiKey}&q=${lat},${lng}`
      : `https://maps.google.com/maps?q=${lat},${lng}&z=15&output=embed`;

    let estimatedDistanceKm: number | null = null;
    let estimatedDeliveryMinutes: number | null = null;

    if (cLat !== null && cLng !== null && !Number.isNaN(cLat) && !Number.isNaN(cLng)) {
      estimatedDistanceKm = this.haversineKm(lat, lng, cLat, cLng);
      estimatedDeliveryMinutes = Math.max(15, Math.round(12 + estimatedDistanceKm * 4));
    }

    return {
      restaurant: { name, address, lat, lng },
      customer:
        cLat !== null && cLng !== null ? { lat: cLat, lng: cLng } : null,
      estimatedDistanceKm,
      estimatedDeliveryMinutes,
      embedUrl,
      directionsUrl,
      googleMapsKeyConfigured: Boolean(apiKey),
    };
  }

  private haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Number((R * c).toFixed(2));
  }
}
