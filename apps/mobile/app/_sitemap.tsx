import React from 'react';
import { Redirect } from 'expo-router';

/**
 * Replaces Expo Router's built-in `/_sitemap`, which listed every route (admin ones included) in
 * production. The app has no public sitemap page; the URL goes home.
 */
export default function Sitemap(): React.JSX.Element {
  return <Redirect href='/' />;
}
