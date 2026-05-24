import { createTool } from "@mastra/core/tools";
import { z } from "zod";

interface ParkGroup {
  id: number;
  name: string;
  parks: Array<{
    id: number;
    name: string;
    country?: string;
    continent?: string;
    latitude?: string;
    longitude?: string;
    timezone?: string;
  }>;
}

async function findParks(parkName: string, maxResults: number) {
  const response = await fetch("https://queue-times.com/parks.json");

  if (!response.ok) {
    throw new Error(`Failed to fetch parks: ${response.status} ${response.statusText}`);
  }

  const groups: ParkGroup[] = await response.json();
  const lowerSearch = parkName.toLowerCase();
  const matches: Array<{
    parkId: string;
    name: string;
    parkUrl: string;
    groupName?: string;
  }> = [];

  for (const group of groups) {
    for (const park of group.parks) {
      if (park.name.toLowerCase().includes(lowerSearch)) {
        matches.push({
          parkId: String(park.id),
          name: park.name,
          parkUrl: `https://queue-times.com/parks/${park.id}`,
          groupName: group.name,
        });

        if (matches.length >= maxResults) {
          return { matches };
        }
      }
    }
  }

  return { matches };
}

interface QueueTimesResponse {
  lands: Array<{
    id: number;
    name: string;
    rides: Array<{
      id: number;
      name: string;
      is_open: boolean;
      wait_time: number;
      last_updated: string;
    }>;
  }>;
  rides: Array<{
    id: number;
    name: string;
    is_open: boolean;
    wait_time: number;
    last_updated: string;
  }>;
}

interface RideItem {
  id: string;
  name: string;
  land: string;
  isOpen: boolean;
  waitTime: number;
  lastUpdatedUtc: string;
}

async function getQueueTimes(parkId: number) {
  const response = await fetch(
    `https://queue-times.com/parks/${parkId}/queue_times.json`
  );

  if (!response.ok) {
    throw new Error(
      `Failed to fetch queue times: ${response.status} ${response.statusText}`
    );
  }

  const data: QueueTimesResponse = await response.json();
  const items: RideItem[] = [];
  const now = new Date().toISOString();

  for (const land of data.lands) {
    for (const ride of land.rides) {
      items.push({
        id: String(ride.id),
        name: ride.name,
        land: land.name,
        isOpen: ride.is_open,
        waitTime: ride.wait_time,
        lastUpdatedUtc: ride.last_updated,
      });
    }
  }

  for (const ride of data.rides) {
    items.push({
      id: String(ride.id),
      name: ride.name,
      land: "",
      isOpen: ride.is_open,
      waitTime: ride.wait_time,
      lastUpdatedUtc: ride.last_updated,
    });
  }

  items.sort((a, b) => a.waitTime - b.waitTime);

  return {
    parkId,
    fetchedAt: now,
    items,
  };
}

export const findQueueTimeParkTool = createTool({
  id: "find-queue-time-park",
  description: "Find a queue-times parkId by park name",
  inputSchema: z.object({
    parkName: z.string(),
    maxResults: z.number().int().min(1).max(5).default(3),
  }),
  outputSchema: z.object({
    matches: z.array(
      z.object({
        parkId: z.string(),
        name: z.string(),
        parkUrl: z.string(),
        groupName: z.string().optional(),
      })
    ),
  }),
  execute: async ({ parkName, maxResults }) => {
    return await findParks(parkName, maxResults ?? 3);
  },
});

export const getQueueTimesLiveTool = createTool({
  id: "get-queue-times-live",
  description: "Get live queue times (wait times) for a specific park by parkId",
  inputSchema: z.object({
    parkId: z.number(),
  }),
  outputSchema: z.object({
    parkId: z.number(),
    fetchedAt: z.string(),
    items: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        land: z.string(),
        isOpen: z.boolean(),
        waitTime: z.number(),
        lastUpdatedUtc: z.string(),
      })
    ),
  }),
  execute: async ({ parkId }) => {
    return await getQueueTimes(parkId);
  },
});
