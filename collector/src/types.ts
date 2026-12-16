// The shapes the site sends, as far as the collector reads them. Every field is optional: the site can change.

export interface RawTag {
  Id?: number;
  Title?: string;
  TagName?: string;
}

/** One vehicle in the list (POST /api/Vehicles). */
export interface RawListItem {
  Id: number;
  Lot?: number;
  Title?: string;
  Year?: number | null;
  Odometer?: number | null;
  OdometerStr?: string;
  Tags?: RawTag[];
  MainImage?: string;
  CurrentPriceStr?: string;
  Currency?: string;
  Bids?: number;
  /** Dubai local time, without an offset. */
  EndDate?: string;
  IsExpired?: boolean;
  MinIncrement?: number;
  AllowToBid?: boolean;
  IsBiddable?: boolean;
}

export interface RawList {
  Data: RawListItem[];
  ServerTime?: string;
  TotalCount?: number;
}

export interface RawOption {
  Id?: number;
  Title?: string;
}

export interface RawGroup {
  Id?: number | null;
  Title?: string | null;
  /** A specification's value ("Jeep", "Automatic"…). */
  Value?: string;
  Options?: RawOption[];
  /** Gallery groups. */
  Images?: { ImageLink?: string }[];
  /** Documents. */
  Link?: string;
}

export interface RawSection {
  Id?: number;
  ViewTypeId?: number;
  Title?: string;
  OptionGroups?: RawGroup[];
  /** The lot's own terms, as HTML. */
  TermsRefined?: string;
}

export interface RawYard {
  ParkingName?: string;
  Latitude?: string;
  Longitude?: string;
}

export interface RawDetailData extends RawListItem {
  Sections?: RawSection[];
  /** Where the car was made or comes from ("United States"). */
  Country?: string;
  CarType?: string;
  ApplyVat?: boolean;
  Yard?: RawYard;
  AllowCustomerInspection?: boolean;
  SimilarVehicles?: unknown[];
}

/** The details of one vehicle, as the page of a lot carries them. */
export interface RawDetail {
  Data: RawDetailData;
  ServerTime?: string;
  CanonicalUrl?: string;
  DepositConfig?: {
    Percentage?: number;
    Online_Percentage?: number;
    Online_MinDeposit?: number;
    Online_MaxDeposit?: number;
    Cheque_Percentage?: number;
  };
}

/** A message of the live channel: a new bid on a lot. */
export interface RawBid {
  itemId?: number;
  auctionType?: number;
  currentPrice?: string;
  currentPriceStr?: string;
  bids?: number;
  /** Dubai local time, without an offset; it moves when a late bid extends the lot. */
  endDate?: string;
  /** The same end, in Unix seconds. */
  endDateTimeStamp?: number;
  approved?: number;
  messageId?: string | number | null;
  // The message also says from which device and country the bid came. The collector never keeps that.
}
