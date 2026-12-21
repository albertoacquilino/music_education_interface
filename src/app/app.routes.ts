/**
 * This file is part of the Music Education Interface project.
 * Copyright (C) 2025 Alberto Acquilino
 *
 * Licensed under the GNU Affero General Public License v3.0.
 * See the LICENSE file for more details.
 */

import { Routes } from '@angular/router';

/**
 * Defines the application routes for the Music Education Interface.
 * This configuration sets up the navigation paths and loading of components.
 */
export const routes: Routes = [
  {
    path: '',
    redirectTo: 'home', // Redirects to the home route
    pathMatch: 'full', // Ensures the entire URL path matches
  },

  {
    path: 'privacy',
    loadComponent: () => import('./i18n/privacy.page').then(m => m.PrivacyPage),
  },
  {
    path: 'home',
    loadComponent: () => import('./pages/tabs/tabs.page').then(m => m.TabsComponent), // Loads the TabsComponent for the home route
    children: [
      {
        path: 'exercise',
        loadComponent: () => import('./pages/home/home.page').then(m => m.HomePage), // Loads the HomePage for the exercise route
      },
      {
        path: 'intonation',
        redirectTo: 'tuner',
        pathMatch: 'full',
      },
      {
        path: 'tuner',
        loadComponent: () => import('./pages/pitchlite/pitchlite.page').then(m => m.PitchComponent),
      },
      {
        path: '',
        redirectTo: 'exercise', // Redirects to the exercise route by default
        pathMatch: 'full',
      }
    ]
  },

  // Uncomment and configure the following routes as needed
  // {
  //   path: 'scroll-image-page',
  //   loadComponent: () => import('./components/scroll-image-selector/scroll-image-test-page').then(m => m.ScrollImagePage),
  // },
  // {
  //   path: 'score',
  //   loadComponent: () => import('./pages/score-test.component').then(m => m.ScoreComponentTest),
  // },
  // {
  //   path: 'dynamics',
  //   loadComponent: () => import('./pages/dynamics-test.component').then(m => m.ScoreComponentTest),
  // }
];
