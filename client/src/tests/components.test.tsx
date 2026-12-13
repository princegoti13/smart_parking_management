import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SlotMapGrid } from "../components/SlotMapGrid";
import { LoginPage } from "../pages/public/AuthPages";
import { AuthProvider } from "../context/AuthContext";
import { ThemeProvider } from "../context/ThemeContext";
import { ParkingSlot } from "../types";

const mockSlots: ParkingSlot[] = [
  {
    _id: "s1",
    locationId: "loc1",
    floorId: { name: "Ground" },
    zoneId: { name: "Zone A" },
    slotNumber: "SKY-001",
    status: "AVAILABLE",
    category: "ELECTRIC_VEHICLE",
    compatibleVehicleTypes: ["EV", "FOUR_WHEELER"],
    hasEvCharger: true,
    isAccessible: false,
    distanceFromGateMeters: 12,
    isActive: true
  },
  {
    _id: "s2",
    locationId: "loc1",
    floorId: { name: "Ground" },
    zoneId: { name: "Zone A" },
    slotNumber: "SKY-002",
    status: "OCCUPIED",
    category: "FOUR_WHEELER",
    compatibleVehicleTypes: ["FOUR_WHEELER"],
    hasEvCharger: false,
    isAccessible: false,
    distanceFromGateMeters: 18,
    currentSessionId: {
      ticketNumber: "TKT-100",
      registrationNumber: "GJ01AB1001",
      entryTime: new Date().toISOString()
    },
    isActive: true
  }
];

describe("Frontend Component Tests", () => {
  it("renders interactive color-coded SlotMapGrid and shows details on click", () => {
    render(<SlotMapGrid slots={mockSlots} canManage />);
    expect(screen.getByText("SKY-001")).toBeInTheDocument();
    expect(screen.getByText("SKY-002")).toBeInTheDocument();

    fireEvent.click(screen.getByText("SKY-002"));
    expect(screen.getByText("Slot SKY-002")).toBeInTheDocument();
    expect(screen.getByText(/TKT-100/)).toBeInTheDocument();
    expect(screen.getAllByAltText("Four-Wheeler")[0]).toHaveAttribute(
      "src",
      "/vehicles/four-wheeler.jpg"
    );
  });

  it("renders Two-Wheeler and Four-Wheeler thumbnail images automatically by slot/vehicle type", () => {
    const mixedSlots: ParkingSlot[] = [
      ...mockSlots,
      {
        _id: "s3",
        locationId: "loc1",
        floorId: { name: "Ground" },
        zoneId: { name: "Zone A" },
        slotNumber: "SKY-TW1",
        status: "AVAILABLE",
        category: "TWO_WHEELER",
        compatibleVehicleTypes: ["TWO_WHEELER"],
        hasEvCharger: false,
        isAccessible: false,
        distanceFromGateMeters: 8,
        isActive: true
      }
    ];
    render(<SlotMapGrid slots={mixedSlots} />);
    expect(screen.getByAltText("Two-Wheeler")).toHaveAttribute("src", "/vehicles/two-wheeler.jpg");
    expect(screen.getAllByAltText("Four-Wheeler")[0]).toHaveAttribute(
      "src",
      "/vehicles/four-wheeler.jpg"
    );
  });

  it("renders LoginPage with email, password, and demo quick-fill buttons", () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <AuthProvider>
            <MemoryRouter>
              <LoginPage />
            </MemoryRouter>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    );

    expect(screen.getByText("Sign in to ParkSmart AI")).toBeInTheDocument();
    expect(screen.getByLabelText("Email Address")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Admin" }));
    expect((screen.getByLabelText("Email Address") as HTMLInputElement).value).toBe(
      "admin@parksmart.local"
    );
  });
});
