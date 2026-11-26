import { describe, expect, it } from 'vitest';
import { inIndia, mapsViewUrl, parseLocation } from './location';

describe('pickup point from a pasted location', () => {
  const shop = { lat: 28.4089, lng: 77.3178 };

  it('reads coordinates and every common Google Maps link format', () => {
    expect(parseLocation('28.4089, 77.3178')).toEqual(shop);
    expect(parseLocation('28.4089,77.3178')).toEqual(shop);
    expect(parseLocation('https://www.google.com/maps/@28.4089,77.3178,17z')).toEqual(shop);
    expect(parseLocation('https://www.google.com/maps?q=28.4089,77.3178')).toEqual(shop);
    expect(parseLocation('https://www.google.com/maps/search/?api=1&query=28.4089%2C77.3178')).toEqual(shop);
    expect(parseLocation('https://maps.google.com/?ll=28.4089,77.3178&z=17')).toEqual(shop);
    expect(parseLocation('https://www.google.com/maps/dir/?api=1&destination=28.4089,77.3178')).toEqual(shop);
  });

  it("prefers the place's own pin over the map's centre", () => {
    const link = 'https://www.google.com/maps/place/Sharma+Dhaba/@28.40,77.30,15z/data=!3m1!4b1!4m6!3m5!3d28.4089!4d77.3178';
    expect(parseLocation(link)).toEqual(shop);
  });

  it('says so for short share links, which a web page cannot follow', () => {
    expect(parseLocation('https://maps.app.goo.gl/AbCdEf123')).toBe('short-link');
  });

  it('refuses nonsense', () => {
    expect(parseLocation('')).toBeNull();
    expect(parseLocation('Sector 15 market')).toBeNull();
    expect(parseLocation('128.4, 77.3')).toBeNull();
  });

  it('India only: a swapped pair is caught', () => {
    expect(inIndia(shop)).toBe(true);
    expect(inIndia({ lat: shop.lng, lng: shop.lat })).toBe(false);
    expect(inIndia({ lat: 51.5, lng: -0.12 })).toBe(false);
  });

  it('a check-on-map link to the exact point', () => {
    expect(mapsViewUrl(shop)).toBe('https://www.google.com/maps/search/?api=1&query=28.408900,77.317800');
  });
});
