<?php

namespace Database\Seeders;

use App\Models\Resource;
use App\Models\ResourceUnit;
use Illuminate\Database\Seeder;

class ResourceSeeder extends Seeder
{
    public function run(): void
    {
        ResourceUnit::query()->delete();
        Resource::query()->delete();

        $resources = [
            // Auditorium
            [
                'name' => 'Chairs',
                'resource_type' => 'auditorium',
                'description' => 'Stackable chairs for auditorium events',
                'units' => ['Chairs'],
            ],
            [
                'name' => 'Mic',
                'resource_type' => 'auditorium',
                'description' => 'Wireless microphone for auditorium',
                'units' => ['MIC'],
            ],
            [
                'name' => 'Projector',
                'resource_type' => 'auditorium',
                'description' => 'Projector for auditorium presentations',
                'units' => ['Projector'],
            ],

            // Smart Room
            [
                'name' => 'Projector',
                'resource_type' => 'smart_room',
                'description' => 'Projector for smart room',
                'units' => ['Projector'],
            ],

            // Handheld Projector
            [
                'name' => 'Projector',
                'resource_type' => 'handheld_projector',
                'description' => 'Handheld projectors available in college',
                'units' => ['Projector-1', 'Projector-2', 'Projector-3'],
            ],
        ];

        foreach ($resources as $resourceData) {
            $units = $resourceData['units'];
            unset($resourceData['units']);

            $resourceData['quantity'] = count($units);
            $resource = Resource::create($resourceData);

            foreach ($units as $unitNumber) {
                ResourceUnit::create([
                    'resource_id' => $resource->id,
                    'unit_number' => $unitNumber,
                    'status' => 'available',
                ]);
            }
        }
    }
}
