import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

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

      const { XMLParser } = require('fast-xml-parser');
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


  async purchaseDomain(hostname: string): Promise<void> {
    const years = '1';

    const params = {
      DomainName: hostname,
      Years: years,
      RegistrantFirstName: 'John',
      RegistrantLastName: 'Doe',
      RegistrantAddress1: '123 Fake Street',
      RegistrantCity: 'New York',
      RegistrantStateProvince: 'NY',
      RegistrantPostalCode: '10001',
      RegistrantCountry: 'US',
      RegistrantPhone: '+1.5555555555',
      RegistrantEmailAddress: 'admin@example.com',
      TechFirstName: 'John',
      TechLastName: 'Doe',
      TechAddress1: '123 Fake Street',
      TechCity: 'New York',
      TechStateProvince: 'NY',
      TechPostalCode: '10001',
      TechCountry: 'US',
      TechPhone: '+1.5555555555',
      TechEmailAddress: 'admin@example.com',
      AdminFirstName: 'John',
      AdminLastName: 'Doe',
      AdminAddress1: '123 Fake Street',
      AdminCity: 'New York',
      AdminStateProvince: 'NY',
      AdminPostalCode: '10001',
      AdminCountry: 'US',
      AdminPhone: '+1.5555555555',
      AdminEmailAddress: 'admin@example.com',
      AuxBillingFirstName: 'John',
      AuxBillingLastName: 'Doe',
      AuxBillingAddress1: '123 Fake Street',
      AuxBillingCity: 'New York',
      AuxBillingStateProvince: 'NY',
      AuxBillingPostalCode: '10001',
      AuxBillingCountry: 'US',
      AuxBillingPhone: '+1.5555555555',
      AuxBillingEmailAddress: 'admin@example.com',
    };

    await this.executeCommand('namecheap.domains.create', params);
    this.logger.log(`Purchase request for domain ${hostname} sent to Namecheap.`);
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
}
