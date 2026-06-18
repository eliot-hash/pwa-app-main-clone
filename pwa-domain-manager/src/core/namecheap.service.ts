import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { XMLParser } from 'fast-xml-parser';

@Injectable()
export class NamecheapService {
  private readonly logger = new Logger(NamecheapService.name);
  private readonly apiUrl: string;
  private readonly apiUser: string;
  private readonly apiKey: string;
  private readonly clientIp: string;

  constructor(private readonly configService: ConfigService) {
    const isProd = this.configService.get<string>('NAMECHEAP_ENV') === 'production';
    this.apiUrl = isProd
      ? 'https://api.namecheap.com/xml.response'
      : 'https://api.sandbox.namecheap.com/xml.response';

    this.apiUser = this.configService.get<string>('NAMECHEAP_API_USER', 'mock_user');
    this.apiKey = this.configService.get<string>('NAMECHEAP_API_KEY', 'mock_key');
    this.clientIp = this.configService.get<string>('NAMECHEAP_CLIENT_IP', '127.0.0.1');
  }

  private buildBaseParams(command: string): Record<string, string> {
    return {
      ApiUser: this.apiUser,
      ApiKey: this.apiKey,
      UserName: this.apiUser,
      ClientIp: this.clientIp,
      Command: command,
    };
  }

  private async executeCommand(command: string, extraParams: Record<string, string>): Promise<any> {
    const params = { ...this.buildBaseParams(command), ...extraParams };
    const query = new URLSearchParams(params).toString();
    const url = `${this.apiUrl}?${query}`;

    this.logger.debug(`Calling Namecheap API: ${command}`);

    try {
      const response = await fetch(url.toString(), { method: 'POST' });
      const text = await response.text();

      const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '_' });
      const jsonObj = parser.parse(text);

      if (jsonObj?.ApiResponse?.Errors && jsonObj.ApiResponse.Errors !== '') {
        const errorData = jsonObj.ApiResponse.Errors;
        this.logger.error(`Namecheap API returned an error for ${command}: \n${JSON.stringify(errorData)}`);
        throw new HttpException('Namecheap API error', HttpStatus.BAD_REQUEST);
      }

      return jsonObj?.ApiResponse?.CommandResponse;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(`Failed to execute Namecheap command ${command}`, error);
      throw new HttpException('Failed to communicate with Namecheap API', HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  async checkDomain(hostname: string): Promise<{ hostname: string; available: boolean; price: number; currency: string; period: string }> {
    const tld = hostname.split('.').slice(-1)[0];

    const [checkResult, pricingResult] = await Promise.all([
      this.executeCommand('namecheap.domains.check', { DomainList: hostname }),
      this.executeCommand('namecheap.users.getPricing', {
        ProductType: 'DOMAIN',
        ActionName: 'REGISTER',
        ProductName: tld,
      }),
    ]);

    const domainCheck = checkResult?.DomainCheckResult;
    const available = domainCheck?._Available === 'true' || domainCheck?._Available === true;
    let price = 0;
    let currency = 'USD';
    try {
      const productList = pricingResult?.UserGetPricingResult?.ProductType?.ProductCategory?.Product;
      const product = Array.isArray(productList) ? productList[0] : productList;
      const priceEntry = Array.isArray(product?.Price) ? product.Price[0] : product?.Price;
      price = parseFloat(priceEntry?._YourPrice || priceEntry?._RegularPrice || '0');
      currency = priceEntry?._Currency || 'USD';
    } catch (e) {
      this.logger.warn(`Could not parse pricing for ${hostname}`);
    }

    return {
      hostname,
      available,
      price,
      currency,
      period: '1 year',
    };
  }


  async purchaseDomain(hostname: string, nameservers?: string[]): Promise<void> {
    const years = '1';

    const params: any = {
      DomainName: hostname,
      Years: years,
      RegistrantFirstName: 'm1ran',
      RegistrantLastName: 'bow',
      RegistrantAddress1: 'Kiev',
      RegistrantCity: 'Kyiv',
      RegistrantStateProvince: 'Kyiv',
      RegistrantPostalCode: '02000',
      RegistrantCountry: 'UA',
      RegistrantPhone: '+380.738773747',
      RegistrantEmailAddress: 'm1ran@beton.win',
      TechFirstName: 'm1ran',
      TechLastName: 'bow',
      TechAddress1: 'Kiev',
      TechCity: 'Kyiv',
      TechStateProvince: 'Kyiv',
      TechPostalCode: '02000',
      TechCountry: 'UA',
      TechPhone: '+380.738773747',
      TechEmailAddress: 'm1ran@beton.win',
      AdminFirstName: 'm1ran',
      AdminLastName: 'bow',
      AdminAddress1: 'Kiev',
      AdminCity: 'Kyiv',
      AdminStateProvince: 'Kyiv',
      AdminPostalCode: '02000',
      AdminCountry: 'UA',
      AdminPhone: '+380.738773747',
      AdminEmailAddress: 'm1ran@beton.win',
      AuxBillingFirstName: 'm1ran',
      AuxBillingLastName: 'bow',
      AuxBillingAddress1: 'Kiev',
      AuxBillingCity: 'Kyiv',
      AuxBillingStateProvince: 'Kyiv',
      AuxBillingPostalCode: '02000',
      AuxBillingCountry: 'UA',
      AuxBillingPhone: '+380.738773747',
      AuxBillingEmailAddress: 'm1ran@beton.win',
    };

    if (nameservers && nameservers.length > 0) {
      params.Nameservers = nameservers.join(',');
    }

    await this.executeCommand('namecheap.domains.create', params);
    this.logger.log(`Purchase request for domain ${hostname} sent to Namecheap.`);
  }

  /**
   * Fetches the renewal price for a domain's TLD from Namecheap.
   */
  async getRenewalPrice(
    hostname: string,
  ): Promise<{ price: number; currency: string }> {
    const tld = hostname.split('.').slice(-1)[0];

    const pricingResult = await this.executeCommand('namecheap.users.getPricing', {
      ProductType: 'DOMAIN',
      ActionName: 'RENEW',
      ProductName: tld,
    });

    let price = 0;
    let currency = 'USD';
    try {
      const productList =
        pricingResult?.UserGetPricingResult?.ProductType?.ProductCategory?.Product;
      const product = Array.isArray(productList) ? productList[0] : productList;
      const priceEntry = Array.isArray(product?.Price)
        ? product.Price[0]
        : product?.Price;
      price = parseFloat(priceEntry?._YourPrice || priceEntry?._RegularPrice || '0');
      currency = priceEntry?._Currency || 'USD';
    } catch (e) {
      this.logger.warn(`Could not parse renewal pricing for ${hostname}`);
    }

    return { price: isNaN(price) ? 0 : price, currency };
  }

  /**
   * Fetches domain details from Namecheap (expiry date, status, lock/whois flags).
   * Used to populate the local expiry date and to validate whether an expired
   * domain can still be renewed.
   */
  async getDomainInfo(hostname: string): Promise<{
    hostname: string;
    status: string;
    createdAt: Date | null;
    expiresAt: Date | null;
    isExpired: boolean;
    isPremium: boolean;
  }> {
    const result = await this.executeCommand('namecheap.domains.getInfo', {
      DomainName: hostname,
    });

    const info = result?.DomainGetInfoResult;
    const details = info?.DomainDetails;

    const createdRaw = details?.CreatedDate;
    const expiresRaw = details?.ExpiredDate;

    const createdAt = createdRaw ? new Date(createdRaw) : null;
    const expiresAt = expiresRaw ? new Date(expiresRaw) : null;

    const status = (info?._Status ?? 'Unknown').toString();
    const isExpired =
      status.toLowerCase() === 'expired' ||
      (expiresAt !== null && expiresAt.getTime() < Date.now());
    const isPremium =
      info?._IsPremium === 'true' || info?._IsPremium === true;

    return {
      hostname,
      status,
      createdAt: createdAt && !isNaN(createdAt.getTime()) ? createdAt : null,
      expiresAt: expiresAt && !isNaN(expiresAt.getTime()) ? expiresAt : null,
      isExpired,
      isPremium,
    };
  }

  /**
   * Renews a domain for the given number of years via Namecheap.
   * Returns the new expiry date and the amount charged by Namecheap.
   */
  async renewDomain(
    hostname: string,
    years = 1,
  ): Promise<{ expiresAt: Date | null; chargedAmount: number }> {
    const result = await this.executeCommand('namecheap.domains.renew', {
      DomainName: hostname,
      Years: String(years),
    });

    const renewResult = result?.DomainRenewResult;
    const expiresRaw = renewResult?.DomainDetails?.ExpiredDate;
    const expiresAt = expiresRaw ? new Date(expiresRaw) : null;
    const chargedAmount = parseFloat(renewResult?._ChargedAmount ?? '0');

    this.logger.log(`Renewal request for domain ${hostname} sent to Namecheap.`);

    return {
      expiresAt: expiresAt && !isNaN(expiresAt.getTime()) ? expiresAt : null,
      chargedAmount: isNaN(chargedAmount) ? 0 : chargedAmount,
    };
  }

  async setCustomNameservers(hostname: string, nameservers: string[]): Promise<void> {
    const splitIndex = hostname.lastIndexOf('.');
    if (splitIndex === -1) {
      throw new Error(`Invalid hostname: ${hostname}`);
    }
    const SLD = hostname.substring(0, splitIndex);
    const TLD = hostname.substring(splitIndex + 1);

    const params = {
      SLD,
      TLD,
      Nameservers: nameservers.join(','),
    };

    await this.executeCommand('namecheap.domains.dns.setCustom', params);
    this.logger.log(`Set custom nameservers for ${hostname} to ${nameservers.join(', ')}.`);
  }

  async setHostRecords(hostname: string, records: { host: string; type: string; address: string }[]): Promise<void> {
    const splitIndex = hostname.lastIndexOf('.');
    const SLD = hostname.substring(0, splitIndex);
    const TLD = hostname.substring(splitIndex + 1);

    const params: any = {
      SLD,
      TLD,
    };

    records.forEach((record, index) => {
      const i = index + 1;
      params[`HostName${i}`] = record.host;
      params[`RecordType${i}`] = record.type;
      params[`Address${i}`] = record.address;
      params[`TTL${i}`] = '60';
    });

    await this.executeCommand('namecheap.domains.dns.setHosts', params);
    this.logger.log(`Set ${records.length} host records for ${hostname}.`);
  }
}
